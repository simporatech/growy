// Supabase Edge Function: Paddle Billing Webhook Handler
// Verifies Paddle-Signature (HMAC-SHA256) and syncs subscription state into public.user_subscriptions.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface PaddleWebhookPayload {
  event_type?: string;
  data?: {
    id?: string;
    customer_id?: string;
    status?: string;
    custom_data?: {
      user_id?: string;
    };
    items?: Array<{
      price?: {
        id?: string;
        billing_cycle?: {
          interval?: string;
        };
      };
    }>;
    current_billing_period?: {
      ends_at?: string;
    };
    scheduled_change?: {
      effective_at?: string;
    };
    next_billed_at?: string;
  };
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function verifyPaddleSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string
): Promise<boolean> {
  const parts = Object.fromEntries(
    signatureHeader.split(';').map((part) => {
      const [k, v] = part.trim().split('=');
      return [k, v];
    })
  );
  const ts = parts['ts'];
  const h1 = parts['h1'];
  if (!ts || !h1) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signed = await crypto.subtle.sign('HMAC', key, encoder.encode(`${ts}:${rawBody}`));
  const expectedBytes = new Uint8Array(signed);

  const actualHex = h1.toLowerCase();
  if (actualHex.length !== expectedBytes.length * 2) return false;
  const actualBytes = new Uint8Array(expectedBytes.length);
  for (let i = 0; i < expectedBytes.length; i++) {
    actualBytes[i] = parseInt(actualHex.slice(i * 2, i * 2 + 2), 16);
  }

  return timingSafeEqual(expectedBytes, actualBytes);
}

function mapPriceToTierAndCycle(priceId: string | undefined): {
  planTier: 'free' | 'plus' | 'pro';
  billingCycle: 'monthly' | 'yearly' | null;
} {
  if (!priceId) return { planTier: 'free', billingCycle: null };

  const plusMonthly = Deno.env.get('PADDLE_PRICE_PLUS_MONTHLY') ?? '';
  const plusYearly = Deno.env.get('PADDLE_PRICE_PLUS_YEARLY') ?? '';
  const proMonthly = Deno.env.get('PADDLE_PRICE_PRO_MONTHLY') ?? '';
  const proYearly = Deno.env.get('PADDLE_PRICE_PRO_YEARLY') ?? '';

  if (priceId === plusMonthly) return { planTier: 'plus', billingCycle: 'monthly' };
  if (priceId === plusYearly) return { planTier: 'plus', billingCycle: 'yearly' };
  if (priceId === proMonthly) return { planTier: 'pro', billingCycle: 'monthly' };
  if (priceId === proYearly) return { planTier: 'pro', billingCycle: 'yearly' };

  return { planTier: 'plus', billingCycle: 'monthly' };
}

function mapPaddleStatus(rawStatus: string | undefined, eventType: string | undefined): string {
  if (eventType === 'subscription.canceled' || rawStatus === 'canceled') return 'canceled';
  if (eventType === 'subscription.trialing' || rawStatus === 'trialing') return 'trialing';
  if (eventType === 'subscription.past_due' || rawStatus === 'past_due') return 'past_due';
  if (rawStatus === 'paused') return 'paused';
  return 'active';
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const webhookSecret = Deno.env.get('PADDLE_WEBHOOK_SECRET');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!webhookSecret || !supabaseUrl || !serviceRoleKey) {
    return new Response('Missing server configuration', { status: 500 });
  }

  const signatureHeader = req.headers.get('Paddle-Signature') ?? '';
  const rawBody = await req.text();

  const isValid = await verifyPaddleSignature(rawBody, signatureHeader, webhookSecret);
  if (!isValid) {
    return new Response('Invalid Paddle signature', { status: 401 });
  }

  const payload = JSON.parse(rawBody) as PaddleWebhookPayload;
  const eventType = payload.event_type ?? '';

  const handledEvents = new Set([
    'subscription.created',
    'subscription.activated',
    'subscription.updated',
    'subscription.trialing',
    'subscription.past_due',
    'subscription.canceled',
  ]);

  if (!handledEvents.has(eventType) || !payload.data) {
    return new Response(JSON.stringify({ ignored: true, eventType }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const data = payload.data;
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

  let userId = data.custom_data?.user_id ?? null;
  if (!userId && data.customer_id) {
    const { data: existing } = await supabaseAdmin
      .from('user_subscriptions')
      .select('user_id')
      .eq('paddle_customer_id', data.customer_id)
      .maybeSingle<{ user_id: string }>();
    userId = existing?.user_id ?? null;
  }

  if (!userId) {
    return new Response(JSON.stringify({ error: 'Unable to resolve user_id' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const priceId = data.items?.[0]?.price?.id;
  const { planTier, billingCycle } = mapPriceToTierAndCycle(priceId);
  const status = mapPaddleStatus(data.status, eventType);

  const trialEndsAt =
    status === 'trialing' ? (data.next_billed_at ?? data.current_billing_period?.ends_at ?? null) : null;
  const currentPeriodEnd = data.current_billing_period?.ends_at ?? data.next_billed_at ?? null;

  const { error } = await supabaseAdmin.from('user_subscriptions').upsert(
    {
      user_id: userId,
      plan_tier: status === 'canceled' ? 'free' : planTier,
      billing_cycle: billingCycle,
      status,
      paddle_customer_id: data.customer_id ?? null,
      paddle_subscription_id: data.id ?? null,
      paddle_price_id: priceId ?? null,
      trial_ends_at: trialEndsAt,
      current_period_end: currentPeriodEnd,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ ok: true, userId, planTier, status }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});

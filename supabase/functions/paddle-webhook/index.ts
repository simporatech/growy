import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  resolveEmailLocale,
  sendCancellationScheduledEmail,
  sendPaymentFailedGraceEmail,
  sendSubscriptionConfirmedEmail,
} from '../_shared/mailer.ts';

const PADDLE_WEBHOOK_SECRET = Deno.env.get('PADDLE_WEBHOOK_SECRET') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

async function verifyPaddleSignature(rawBody: string, signatureHeader: string | null, secret: string): Promise<boolean> {
  if (!signatureHeader || !secret) return false;
  const parts = Object.fromEntries(signatureHeader.split(';').map((part) => part.split('=')));
  const ts = parts['ts'];
  const h1 = parts['h1'];
  if (!ts || !h1) return false;

  const signedPayload = `${ts}:${rawBody}`;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(signedPayload));
  const computedHex = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return computedHex === h1;
}

function resolveTierFromPrice(priceId: string): { tier: 'plus' | 'pro'; cycle: 'monthly' | 'yearly' } | null {
  const plusMonthly = Deno.env.get('PADDLE_PRICE_PLUS_MONTHLY') ?? Deno.env.get('VITE_PADDLE_PRICE_PLUS_MONTHLY');
  const plusYearly = Deno.env.get('PADDLE_PRICE_PLUS_YEARLY') ?? Deno.env.get('VITE_PADDLE_PRICE_PLUS_YEARLY');
  const proMonthly = Deno.env.get('PADDLE_PRICE_PRO_MONTHLY') ?? Deno.env.get('VITE_PADDLE_PRICE_PRO_MONTHLY');
  const proYearly = Deno.env.get('PADDLE_PRICE_PRO_YEARLY') ?? Deno.env.get('VITE_PADDLE_PRICE_PRO_YEARLY');

  if (priceId === plusMonthly) return { tier: 'plus', cycle: 'monthly' };
  if (priceId === plusYearly) return { tier: 'plus', cycle: 'yearly' };
  if (priceId === proMonthly) return { tier: 'pro', cycle: 'monthly' };
  if (priceId === proYearly) return { tier: 'pro', cycle: 'yearly' };
  return null;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get('Paddle-Signature');

  const isValid = await verifyPaddleSignature(rawBody, signature, PADDLE_WEBHOOK_SECRET);
  if (!isValid) {
    console.error('Invalid Paddle webhook signature');
    return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 401 });
  }

  const event = JSON.parse(rawBody);
  const eventType: string = event.event_type ?? '';
  const data = event.data ?? {};

  const handledEvents = [
    'subscription.created',
    'subscription.activated',
    'subscription.updated',
    'subscription.trialing',
    'subscription.past_due',
    'subscription.canceled',
  ];

  if (!handledEvents.includes(eventType)) {
    return new Response(JSON.stringify({ received: true, ignored: eventType }), { status: 200 });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const customerId: string | null = data.customer_id ?? null;
  const subscriptionId: string | null = data.id ?? null;
  const priceId: string = data.items?.[0]?.price?.id ?? '';
  const rawStatus: string = data.status ?? 'active';

  let userId: string | null = data.custom_data?.user_id ?? null;
  if (!userId && customerId) {
    const { data: existing } = await supabase
      .from('user_subscriptions')
      .select('user_id')
      .eq('paddle_customer_id', customerId)
      .maybeSingle();
    userId = existing?.user_id ?? null;
  }

  if (!userId) {
    console.error('No user_id resolved for Paddle subscription:', subscriptionId);
    return new Response(JSON.stringify({ error: 'Missing user_id' }), { status: 400 });
  }

  const { data: existingSub } = await supabase
    .from('user_subscriptions')
    .select('is_lifetime, paddle_subscription_id, cancel_at_period_end, locale')
    .eq('user_id', userId)
    .maybeSingle();

  if (
    existingSub?.is_lifetime ||
    existingSub?.paddle_subscription_id?.startsWith('lifetime_')
  ) {
    return new Response(
      JSON.stringify({ received: true, skipped: 'lifetime_vip_protected' }),
      { status: 200 }
    );
  }

  const mapped = resolveTierFromPrice(priceId);
  const isCanceled = eventType === 'subscription.canceled' || rawStatus === 'canceled';
  const isPastDue = eventType === 'subscription.past_due' || rawStatus === 'past_due';
  const isConfirmedEvent = ['subscription.created', 'subscription.activated', 'subscription.trialing'].includes(
    eventType
  );
  const planTier = isCanceled ? 'free' : (mapped?.tier ?? 'pro');
  const billingCycle = isCanceled ? null : (mapped?.cycle ?? 'monthly');
  const cancelAtPeriodEnd = isCanceled ? false : data.scheduled_change?.action === 'cancel';
  const gracePeriodEndsAt = isPastDue
    ? new Date(Date.now() + 7 * 86400000).toISOString()
    : isConfirmedEvent || isCanceled
      ? null
      : undefined;

  const upsertPayload: Record<string, unknown> = {
    user_id: userId,
    plan_tier: planTier,
    billing_cycle: billingCycle,
    status: rawStatus,
    paddle_customer_id: customerId,
    paddle_subscription_id: subscriptionId,
    paddle_price_id: priceId || null,
    trial_ends_at: data.current_billing_period?.ends_at ?? null,
    current_period_end: data.current_billing_period?.ends_at ?? null,
    cancel_at_period_end: cancelAtPeriodEnd,
    canceled_at: isCanceled || cancelAtPeriodEnd ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };

  if (gracePeriodEndsAt !== undefined) {
    upsertPayload.grace_period_ends_at = gracePeriodEndsAt;
  }

  const { error } = await supabase.from('user_subscriptions').upsert(upsertPayload, {
    onConflict: 'user_id',
  });

  if (error) {
    console.error('Supabase upsert error:', error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  const { data: userRes } = await supabase.auth.admin.getUserById(userId);
  const userEmail = userRes?.user?.email;
  const emailLocale = resolveEmailLocale(existingSub?.locale, userRes?.user?.user_metadata?.locale);
  const planName = planTier === 'pro' ? 'Growy Pro' : planTier === 'plus' ? 'Growy Plus' : 'Growy Free';

  if (userEmail) {
    if (isConfirmedEvent) {
      await sendSubscriptionConfirmedEmail({
        to: userEmail,
        planName,
        billingCycle: billingCycle ?? 'monthly',
        isTrial: rawStatus === 'trialing',
        nextBillingDate: data.current_billing_period?.ends_at ?? null,
        locale: emailLocale,
      });
    } else if (isPastDue && gracePeriodEndsAt) {
      await sendPaymentFailedGraceEmail({
        to: userEmail,
        planName,
        graceEndsAt: gracePeriodEndsAt,
        locale: emailLocale,
      });
    } else if (
      isCanceled ||
      (eventType === 'subscription.updated' &&
        data.scheduled_change?.action === 'cancel' &&
        !existingSub?.cancel_at_period_end)
    ) {
      await sendCancellationScheduledEmail({
        to: userEmail,
        planName,
        accessEndsAt: data.current_billing_period?.ends_at ?? new Date().toISOString(),
        locale: emailLocale,
      });
    }
  }

  return new Response(JSON.stringify({ ok: true, userId, planTier, status: rawStatus }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});

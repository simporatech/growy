import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { resolveEmailLocale, sendCancellationScheduledEmail } from '../_shared/mailer.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function getPaddleApiBase(): string {
  const env = (Deno.env.get('PADDLE_ENV') ?? Deno.env.get('VITE_PADDLE_ENV') ?? 'sandbox')
    .trim()
    .toLowerCase();
  return env === 'production' ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com';
}

function getPlanDisplayName(tier: string): string {
  if (tier === 'pro') return 'Growy Pro';
  if (tier === 'plus') return 'Growy Plus';
  return 'Growy Free';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const paddleApiKey = Deno.env.get('PADDLE_API_KEY') ?? '';

  if (!supabaseUrl || !serviceRoleKey || !paddleApiKey) {
    return new Response(JSON.stringify({ error: 'Missing server billing configuration' }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!jwt) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
  const {
    data: { user },
    error: authError,
  } = await supabaseAdmin.auth.getUser(jwt);

  if (authError || !user) {
    return new Response(JSON.stringify({ error: 'Invalid session' }), {
      status: 401,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const { action } = (await req.json().catch(() => ({}))) as {
    action?: 'cancel' | 'resume' | 'portal';
  };

  if (!action || !['cancel', 'resume', 'portal'].includes(action)) {
    return new Response(JSON.stringify({ error: 'Invalid action' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const { data: sub, error: subError } = await supabaseAdmin
    .from('user_subscriptions')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (subError || !sub) {
    return new Response(JSON.stringify({ error: 'No subscription found' }), {
      status: 404,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const paddleBase = getPaddleApiBase();
  const paddleHeaders = {
    Authorization: `Bearer ${paddleApiKey}`,
    'Content-Type': 'application/json',
  };

  if (action === 'portal') {
    if (!sub.paddle_customer_id) {
      return new Response(JSON.stringify({ error: 'No Paddle customer linked' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const portalRes = await fetch(
      `${paddleBase}/customers/${sub.paddle_customer_id}/portal-sessions`,
      {
        method: 'POST',
        headers: paddleHeaders,
        body: JSON.stringify({}),
      }
    );

    const portalJson = await portalRes.json();
    if (!portalRes.ok) {
      return new Response(
        JSON.stringify({ error: portalJson?.error?.detail ?? 'Failed to open billing portal' }),
        {
          status: 502,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    const url =
      portalJson?.data?.urls?.general?.overview ??
      portalJson?.data?.urls?.subscriptions?.[0]?.update_subscription_payment_method ??
      null;

    return new Response(JSON.stringify({ url }), {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  if (!sub.paddle_subscription_id) {
    return new Response(JSON.stringify({ error: 'No active Paddle subscription ID' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  if (action === 'cancel') {
    const cancelRes = await fetch(
      `${paddleBase}/subscriptions/${sub.paddle_subscription_id}/cancel`,
      {
        method: 'POST',
        headers: paddleHeaders,
        body: JSON.stringify({ effective_from: 'next_billing_period' }),
      }
    );

    if (!cancelRes.ok) {
      const errJson = await cancelRes.json().catch(() => ({}));
      return new Response(
        JSON.stringify({ error: errJson?.error?.detail ?? 'Failed to schedule cancellation' }),
        {
          status: 502,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    const canceledAt = new Date().toISOString();
    await supabaseAdmin
      .from('user_subscriptions')
      .update({
        cancel_at_period_end: true,
        canceled_at: canceledAt,
        updated_at: canceledAt,
      })
      .eq('user_id', user.id);

    if (user.email) {
      await sendCancellationScheduledEmail({
        to: user.email,
        planName: getPlanDisplayName(sub.plan_tier),
        accessEndsAt: sub.current_period_end ?? sub.trial_ends_at,
        locale: resolveEmailLocale(sub.locale, user.user_metadata?.locale),
      });
    }

    return new Response(JSON.stringify({ ok: true, cancel_at_period_end: true }), {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  // action === 'resume'
  const resumeRes = await fetch(`${paddleBase}/subscriptions/${sub.paddle_subscription_id}`, {
    method: 'PATCH',
    headers: paddleHeaders,
    body: JSON.stringify({ scheduled_change: null }),
  });

  if (!resumeRes.ok) {
    const errJson = await resumeRes.json().catch(() => ({}));
    return new Response(
      JSON.stringify({ error: errJson?.error?.detail ?? 'Failed to resume subscription' }),
      {
        status: 502,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      }
    );
  }

  await supabaseAdmin
    .from('user_subscriptions')
    .update({
      cancel_at_period_end: false,
      canceled_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', user.id);

  return new Response(JSON.stringify({ ok: true, cancel_at_period_end: false }), {
    status: 200,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
});


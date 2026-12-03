import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  resolveEmailLocale,
  sendAccountDeletedEmail,
  sendCancellationScheduledEmail,
  sendInactivityWarningEmail,
  sendRenewalReminderEmail,
} from '../_shared/mailer.ts';

function getPlanLabel(tier: string): string {
  if (tier === 'pro') return 'Growy Pro';
  if (tier === 'plus') return 'Growy Plus';
  return 'Growy Free';
}

function getPriceLabel(tier: string, cycle: string | null): string {
  if (tier === 'pro') return cycle === 'yearly' ? '$79.99/yr' : '$9.99/mo';
  if (tier === 'plus') return cycle === 'yearly' ? '$39.99/yr' : '$4.99/mo';
  return '$0';
}

Deno.serve(async (req) => {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';

  const authHeader = req.headers.get('Authorization') ?? '';
  const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
  const headerSecret = req.headers.get('x-cron-secret')?.trim() ?? '';

  const isAuthorized =
    (cronSecret && (bearer === cronSecret || headerSecret === cronSecret)) ||
    (serviceRoleKey && bearer === serviceRoleKey);

  if (!isAuthorized) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
  const now = new Date();
  const nowIso = now.toISOString();
  const threeDaysLaterIso = new Date(now.getTime() + 3 * 86400000).toISOString();
  const days83AgoIso = new Date(now.getTime() - 83 * 86400000).toISOString();
  const sixDaysAgoIso = new Date(now.getTime() - 6 * 86400000).toISOString();
  const days90AgoIso = new Date(now.getTime() - 90 * 86400000).toISOString();

  const stats = {
    renewalsReminded: 0,
    graceExpiredDowngraded: 0,
    inactivityWarned: 0,
    inactiveDeleted: 0,
  };

  const isLifetimeSub = (row: { is_lifetime?: boolean | null; paddle_subscription_id?: string | null }) =>
    Boolean(row.is_lifetime) || Boolean(row.paddle_subscription_id?.startsWith('lifetime_'));

  const isProtectedFromInactivityPurge = (row: {
    plan_tier?: string | null;
    status?: string | null;
    is_lifetime?: boolean | null;
    paddle_subscription_id?: string | null;
  }) =>
    isLifetimeSub(row) ||
    ((row.plan_tier === 'plus' || row.plan_tier === 'pro') &&
      (row.status === 'active' || row.status === 'trialing' || row.status === 'past_due'));

  // 1. Upcoming Renewals (within next 3 days, not scheduled for cancellation, not lifetime)
  const { data: upcomingRenewals } = await supabaseAdmin
    .from('user_subscriptions')
    .select('*')
    .in('status', ['active', 'trialing'])
    .eq('cancel_at_period_end', false)
    .eq('is_lifetime', false)
    .neq('plan_tier', 'free')
    .gte('current_period_end', nowIso)
    .lte('current_period_end', threeDaysLaterIso);

  for (const sub of upcomingRenewals ?? []) {
    if (isLifetimeSub(sub)) continue;
    if (sub.last_renewal_reminder_for && sub.last_renewal_reminder_for === sub.current_period_end) {
      continue;
    }
    const { data: userRes } = await supabaseAdmin.auth.admin.getUserById(sub.user_id);
    const email = userRes?.user?.email;
    if (email) {
      await sendRenewalReminderEmail({
        to: email,
        planName: getPlanLabel(sub.plan_tier),
        renewalDate: sub.current_period_end,
        amountLabel: getPriceLabel(sub.plan_tier, sub.billing_cycle),
        isTrial: sub.status === 'trialing',
        locale: resolveEmailLocale(sub.locale, userRes?.user?.user_metadata?.locale),
      });
      await supabaseAdmin
        .from('user_subscriptions')
        .update({ last_renewal_reminder_for: sub.current_period_end, updated_at: nowIso })
        .eq('user_id', sub.user_id);
      stats.renewalsReminded++;
    }
  }

  // 2. Expired 7-Day Grace Periods
  const { data: expiredGrace } = await supabaseAdmin
    .from('user_subscriptions')
    .select('*')
    .eq('status', 'past_due')
    .eq('is_lifetime', false)
    .lte('grace_period_ends_at', nowIso);

  for (const sub of expiredGrace ?? []) {
    if (isLifetimeSub(sub)) continue;
    await supabaseAdmin
      .from('user_subscriptions')
      .update({
        plan_tier: 'free',
        status: 'canceled',
        cancel_at_period_end: false,
        grace_period_ends_at: null,
        updated_at: nowIso,
      })
      .eq('user_id', sub.user_id);

    const { data: userRes } = await supabaseAdmin.auth.admin.getUserById(sub.user_id);
    const email = userRes?.user?.email;
    if (email) {
      await sendCancellationScheduledEmail({
        to: email,
        planName: getPlanLabel(sub.plan_tier),
        accessEndsAt: nowIso,
        locale: resolveEmailLocale(sub.locale, userRes?.user?.user_metadata?.locale),
      });
    }
    stats.graceExpiredDowngraded++;
  }

  // 3. Day 83 Inactivity Warning (7 days before Day 90 purge; never Lifetime or paying Plus/Pro)
  const { data: inactiveWarnCandidates } = await supabaseAdmin
    .from('user_subscriptions')
    .select('user_id, plan_tier, status, last_active_at, is_lifetime, paddle_subscription_id, locale')
    .eq('is_lifetime', false)
    .lte('last_active_at', days83AgoIso)
    .is('inactivity_warned_at', null);

  for (const row of inactiveWarnCandidates ?? []) {
    if (isProtectedFromInactivityPurge(row)) continue;

    const { data: userRes } = await supabaseAdmin.auth.admin.getUserById(row.user_id);
    const email = userRes?.user?.email;
    if (email) {
      await sendInactivityWarningEmail({
        to: email,
        locale: resolveEmailLocale(row.locale, userRes?.user?.user_metadata?.locale),
      });
      await supabaseAdmin
        .from('user_subscriptions')
        .update({
          inactivity_warned_at: nowIso,
          inactivity_warning_sent_at: nowIso,
          updated_at: nowIso,
        })
        .eq('user_id', row.user_id);
      stats.inactivityWarned++;
    }
  }

  // 4. Day 90 Inactivity Auto-Deletion (requires 6+ days since Day 83 warning; never Lifetime or paying Plus/Pro)
  const { data: inactiveDeleteCandidates } = await supabaseAdmin
    .from('user_subscriptions')
    .select('user_id, plan_tier, status, last_active_at, inactivity_warned_at, is_lifetime, paddle_subscription_id, locale')
    .eq('is_lifetime', false)
    .lte('last_active_at', days90AgoIso)
    .not('inactivity_warned_at', 'is', null)
    .lte('inactivity_warned_at', sixDaysAgoIso);

  for (const row of inactiveDeleteCandidates ?? []) {
    if (isProtectedFromInactivityPurge(row)) continue;

    const { data: userRes } = await supabaseAdmin.auth.admin.getUserById(row.user_id);
    const email = userRes?.user?.email;
    if (email) {
      await sendAccountDeletedEmail({
        to: email,
        locale: resolveEmailLocale(row.locale, userRes?.user?.user_metadata?.locale),
      });
    }

    // Explicitly purge all public user records before deleting auth user
    await supabaseAdmin.from('deferred_plans').delete().eq('user_id', row.user_id);
    await supabaseAdmin.from('user_vaults').delete().eq('user_id', row.user_id);
    await supabaseAdmin.from('user_sessions').delete().eq('user_id', row.user_id);
    await supabaseAdmin.from('user_subscriptions').delete().eq('user_id', row.user_id);
    await supabaseAdmin.auth.admin.deleteUser(row.user_id);
    stats.inactiveDeleted++;
  }

  return new Response(JSON.stringify({ ok: true, stats }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});


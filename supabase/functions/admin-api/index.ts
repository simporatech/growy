import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  EmailLocale,
  sendAdminAccessConfirmationEmail,
} from '../_shared/mailer.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function isLifetimeRow(row: {
  is_lifetime?: boolean | null;
  paddle_subscription_id?: string | null;
}): boolean {
  return Boolean(row.is_lifetime) || Boolean(row.paddle_subscription_id?.startsWith('lifetime_'));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Missing Supabase server configuration' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!jwt) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
  const {
    data: { user: caller },
    error: authError,
  } = await supabaseAdmin.auth.getUser(jwt);

  if (authError || !caller) {
    return jsonResponse({ error: 'Invalid session' }, 401);
  }

  // Strict Super-Admin Verification
  const { data: callerSub, error: callerSubErr } = await supabaseAdmin
    .from('user_subscriptions')
    .select('is_super_admin')
    .eq('user_id', caller.id)
    .maybeSingle<{ is_super_admin: boolean }>();

  if (callerSubErr || !callerSub?.is_super_admin) {
    return jsonResponse({ error: 'Forbidden: Super Admin privileges required' }, 403);
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'overview') {
    const [usersRes, subsRes, vaultsRes, deferredRes, sessionsRes, dbStatsRes] = await Promise.all([
      supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      supabaseAdmin.from('user_subscriptions').select('*'),
      supabaseAdmin.from('user_vaults').select('user_id, payload, updated_at'),
      supabaseAdmin.from('deferred_plans').select('user_id, id'),
      supabaseAdmin.from('user_sessions').select('user_id, device_id, last_active_at'),
      supabaseAdmin.rpc('get_admin_db_stats'),
    ]);

    if (usersRes.error) {
      return jsonResponse({ error: usersRes.error.message }, 500);
    }

    const authUsers = usersRes.data?.users ?? [];
    const subMap = new Map<string, Record<string, unknown>>();
    for (const s of subsRes.data ?? []) {
      subMap.set(String(s.user_id), s as Record<string, unknown>);
    }

    const vaultMap = new Map<
      string,
      {
        accounts: number;
        transactions: number;
        budgets: number;
        goals: number;
        recurringRules: number;
        loans: number;
        deferredInVault: number;
        bytes: number;
      }
    >();
    const encoder = new TextEncoder();

    for (const v of vaultsRes.data ?? []) {
      const uid = String(v.user_id);
      const payload = (v.payload ?? {}) as { data?: Record<string, unknown[]> };
      const data = payload.data ?? {};
      const accountsRaw = Array.isArray(data.accounts) ? data.accounts : [];
      const budgetsRaw = Array.isArray(data.budgets) ? data.budgets : [];
      const txsRaw = Array.isArray(data.transactions) ? data.transactions : [];
      const subsArr = Array.isArray(data.subscriptions) ? data.subscriptions : [];
      const loansArr = Array.isArray(data.loans) ? data.loans : [];
      const deferredArr = Array.isArray(data.deferredPlans) ? data.deferredPlans : [];

      const nonSystemAccounts = accountsRaw.filter(
        (a) => !(a && typeof a === 'object' && (a as { isSystem?: boolean }).isSystem)
      ).length;
      const expenseBudgets = budgetsRaw.filter(
        (b) => b && typeof b === 'object' && (b as { kind?: string }).kind !== 'income'
      ).length;
      const incomeGoals = budgetsRaw.filter(
        (b) => b && typeof b === 'object' && (b as { kind?: string }).kind === 'income'
      ).length;

      const bytes = encoder.encode(JSON.stringify(v.payload ?? {})).length;
      vaultMap.set(uid, {
        accounts: nonSystemAccounts,
        transactions: txsRaw.length,
        budgets: expenseBudgets,
        goals: incomeGoals,
        recurringRules: subsArr.length,
        loans: loansArr.length,
        deferredInVault: deferredArr.length,
        bytes,
      });
    }

    const deferredCountMap = new Map<string, number>();
    for (const d of deferredRes.data ?? []) {
      const uid = String(d.user_id);
      deferredCountMap.set(uid, (deferredCountMap.get(uid) ?? 0) + 1);
    }

    const sessionCountMap = new Map<string, number>();
    for (const sess of sessionsRes.data ?? []) {
      const uid = String(sess.user_id);
      sessionCountMap.set(uid, (sessionCountMap.get(uid) ?? 0) + 1);
    }

    const nowMs = Date.now();
    let freeUsers = 0;
    let plusUsers = 0;
    let proUsers = 0;
    let lifetimeUsers = 0;
    let trialingUsers = 0;
    let superAdminsCount = 0;
    let active7d = 0;
    let active30d = 0;
    let atRiskInactive83d = 0;
    let totalRecords = 0;
    let totalEstimatedUserBytes = 0;

    const users = authUsers.map((u) => {
      const sub = subMap.get(u.id) ?? {};
      const isLifetime = isLifetimeRow({
        is_lifetime: Boolean(sub.is_lifetime),
        paddle_subscription_id:
          typeof sub.paddle_subscription_id === 'string' ? sub.paddle_subscription_id : null,
      });
      const isSuperAdmin = Boolean(sub.is_super_admin);
      const rawTier = (typeof sub.plan_tier === 'string' ? sub.plan_tier : 'free') as
        | 'free'
        | 'plus'
        | 'pro';
      const status = typeof sub.status === 'string' ? sub.status : 'active';
      const effectiveTier = isLifetime ? 'pro' : status === 'canceled' ? 'free' : rawTier;

      if (isSuperAdmin) superAdminsCount++;
      if (isLifetime) lifetimeUsers++;
      else if (status === 'trialing') trialingUsers++;
      else if (effectiveTier === 'pro') proUsers++;
      else if (effectiveTier === 'plus') plusUsers++;
      else freeUsers++;

      const lastActiveAt =
        typeof sub.last_active_at === 'string'
          ? sub.last_active_at
          : u.last_sign_in_at ?? u.created_at;
      const lastActiveMs = Date.parse(lastActiveAt) || Date.parse(u.created_at) || nowMs;
      const daysInactive = Math.max(0, Math.floor((nowMs - lastActiveMs) / 86400000));

      if (daysInactive <= 7) active7d++;
      if (daysInactive <= 30) active30d++;

      const isExemptFromPurge =
        isLifetime ||
        ((rawTier === 'plus' || rawTier === 'pro') &&
          (status === 'active' || status === 'trialing' || status === 'past_due'));

      if (!isExemptFromPurge && daysInactive >= 83) {
        atRiskInactive83d++;
      }

      const vMetrics = vaultMap.get(u.id) ?? {
        accounts: 0,
        transactions: 0,
        budgets: 0,
        goals: 0,
        recurringRules: 0,
        loans: 0,
        deferredInVault: 0,
        bytes: 0,
      };
      const deferredPlans = Math.max(
        deferredCountMap.get(u.id) ?? 0,
        vMetrics.deferredInVault
      );
      const activeDevices = sessionCountMap.get(u.id) ?? 0;

      const userRecordCount =
        vMetrics.accounts +
        vMetrics.transactions +
        vMetrics.budgets +
        vMetrics.goals +
        vMetrics.recurringRules +
        vMetrics.loans +
        deferredPlans +
        activeDevices;
      totalRecords += userRecordCount;

      const estimatedBytes =
        vMetrics.bytes + deferredPlans * 320 + activeDevices * 220 + 512;
      totalEstimatedUserBytes += estimatedBytes;

      return {
        id: u.id,
        email: u.email ?? '',
        username:
          typeof sub.username === 'string' && sub.username.trim().length > 0
            ? sub.username.trim().toLowerCase()
            : (u.email ?? '').trim().toLowerCase(),
        locale: sub.locale === 'es' ? 'es' : 'en',
        createdAt: u.created_at,
        lastActiveAt,
        inactivityWarnedAt:
          typeof sub.inactivity_warned_at === 'string' ? sub.inactivity_warned_at : null,
        daysInactive,
        daysUntilPurge: isExemptFromPurge ? null : Math.max(0, 90 - daysInactive),
        isExemptFromPurge,
        planTier: effectiveTier,
        rawPlanTier: rawTier,
        status,
        isLifetime,
        isSuperAdmin,
        completedTours: Array.isArray(sub.completed_tours)
          ? sub.completed_tours.filter((item): item is string => typeof item === 'string')
          : [],
        trialEndsAt: typeof sub.trial_ends_at === 'string' ? sub.trial_ends_at : null,
        currentPeriodEnd:
          typeof sub.current_period_end === 'string' ? sub.current_period_end : null,
        counts: {
          accounts: vMetrics.accounts,
          transactions: vMetrics.transactions,
          deferredPlans,
          budgets: vMetrics.budgets,
          goals: vMetrics.goals,
          recurringRules: vMetrics.recurringRules,
          loans: vMetrics.loans,
          activeDevices,
        },
        estimatedBytes,
      };
    });

    const dbStats = (dbStatsRes.data ?? {}) as { database_bytes?: number };

    return jsonResponse({
      kpis: {
        totalUsers: authUsers.length,
        freeUsers,
        plusUsers,
        proUsers,
        lifetimeUsers,
        trialingUsers,
        superAdminsCount,
        active7d,
        active30d,
        atRiskInactive83d,
        databaseBytes: Number(dbStats.database_bytes) || 0,
        totalEstimatedUserBytes,
        totalRecords,
      },
      users,
    });
  }

  if (action === 'create_user') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const rawUsername = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const normalizedUsername = rawUsername
      ? rawUsername.startsWith('@') && !rawUsername.slice(1).includes('@')
        ? rawUsername.slice(1)
        : rawUsername
      : email;
    const tier = typeof body.tier === 'string' ? body.tier : 'free';
    const grantSuperAdmin = Boolean(body.grantSuperAdmin);

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Valid email is required' }, 400);
    }
    if (
      !/^[a-z0-9._-]{3,24}$/.test(normalizedUsername) &&
      normalizedUsername !== email
    ) {
      return jsonResponse(
        { error: 'Username must be 3-24 characters (letters, numbers, ., _, -)' },
        400
      );
    }
    if (password.length < 6) {
      return jsonResponse({ error: 'Password must be at least 6 characters' }, 400);
    }

    const { data: takenRow } = await supabaseAdmin
      .from('user_subscriptions')
      .select('user_id')
      .eq('username', normalizedUsername)
      .maybeSingle<{ user_id: string }>();

    if (takenRow) {
      return jsonResponse({ error: 'Username is already taken' }, 409);
    }

    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { username: normalizedUsername },
    });

    if (createErr || !created.user) {
      return jsonResponse({ error: createErr?.message ?? 'Failed to create user' }, 400);
    }

    const newUid = created.user.id;
    const isLifetime = tier === 'lifetime';
    const planTier = isLifetime ? 'pro' : tier === 'plus' || tier === 'pro' ? tier : 'free';

    const { error: subErr } = await supabaseAdmin.from('user_subscriptions').upsert({
      user_id: newUid,
      username: normalizedUsername,
      plan_tier: planTier,
      status: 'active',
      is_lifetime: isLifetime,
      is_super_admin: grantSuperAdmin,
      paddle_subscription_id: isLifetime ? `lifetime_${newUid}` : null,
      locale: null,
      last_active_at: new Date().toISOString(),
    });

    if (subErr) {
      return jsonResponse({ error: subErr.message }, 500);
    }

    const emailRes = await sendAdminAccessConfirmationEmail({
      to: email,
      locale: null,
      isNewUser: true,
    });

    return jsonResponse({
      ok: true,
      userId: newUid,
      emailSent: emailRes.ok,
      emailError: emailRes.error ?? null,
    });
  }

  const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId : '';
  if (!targetUserId) {
    return jsonResponse({ error: 'targetUserId is required' }, 400);
  }

  if (action === 'set_super_admin') {
    const nextAdmin = Boolean(body.isSuperAdmin);
    if (targetUserId === caller.id && !nextAdmin) {
      return jsonResponse(
        { error: 'Cannot revoke your own Super Admin privileges' },
        400
      );
    }
    const { error } = await supabaseAdmin
      .from('user_subscriptions')
      .upsert({ user_id: targetUserId, is_super_admin: nextAdmin });
    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ ok: true });
  }

  if (action === 'set_lifetime') {
    const nextLifetime = Boolean(body.isLifetime);
    const updatePayload = nextLifetime
      ? {
          user_id: targetUserId,
          plan_tier: 'pro',
          status: 'active',
          is_lifetime: true,
          paddle_subscription_id: `lifetime_${targetUserId}`,
          trial_ends_at: null,
          current_period_end: null,
          cancel_at_period_end: false,
          canceled_at: null,
          grace_period_ends_at: null,
        }
      : {
          user_id: targetUserId,
          plan_tier: 'free',
          status: 'active',
          is_lifetime: false,
          paddle_subscription_id: null,
          trial_ends_at: null,
          current_period_end: null,
        };
    const { error } = await supabaseAdmin
      .from('user_subscriptions')
      .upsert(updatePayload);
    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ ok: true });
  }

  if (action === 'update_plan') {
    const mode = typeof body.tier === 'string' ? body.tier : 'free';
    if (mode === 'trial') {
      const trialEndsAt =
        typeof body.trialEndsAt === 'string' && body.trialEndsAt
          ? new Date(body.trialEndsAt).toISOString()
          : new Date(Date.now() + 30 * 86400000).toISOString();
      const { error } = await supabaseAdmin.from('user_subscriptions').upsert({
        user_id: targetUserId,
        plan_tier: 'pro',
        status: 'trialing',
        is_lifetime: false,
        trial_ends_at: trialEndsAt,
        current_period_end: trialEndsAt,
        cancel_at_period_end: false,
      });
      if (error) return jsonResponse({ error: error.message }, 500);
      return jsonResponse({ ok: true });
    }

    const nextTier = mode === 'plus' || mode === 'pro' ? mode : 'free';
    const { error } = await supabaseAdmin.from('user_subscriptions').upsert({
      user_id: targetUserId,
      plan_tier: nextTier,
      status: 'active',
      is_lifetime: false,
      trial_ends_at: null,
      cancel_at_period_end: false,
    });
    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ ok: true });
  }

  if (action === 'revoke_all_devices') {
    const { error } = await supabaseAdmin
      .from('user_sessions')
      .delete()
      .eq('user_id', targetUserId);
    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ ok: true });
  }

  if (action === 'reset_user_tour') {
    const { error } = await supabaseAdmin
      .from('user_subscriptions')
      .upsert(
        {
          user_id: targetUserId,
          completed_tours: [],
        },
        { onConflict: 'user_id' }
      );
    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ ok: true });
  }

  if (action === 'send_confirmation_email' || action === 'sendConfirmationEmail') {
    const { data: targetUserData, error: targetUserErr } =
      await supabaseAdmin.auth.admin.getUserById(targetUserId);
    if (targetUserErr || !targetUserData?.user?.email) {
      return jsonResponse({ error: targetUserErr?.message ?? 'Target user email not found' }, 404);
    }

    const { data: targetSub } = await supabaseAdmin
      .from('user_subscriptions')
      .select('locale')
      .eq('user_id', targetUserId)
      .maybeSingle<{ locale: string | null }>();

    const subLocale: EmailLocale | null =
      targetSub?.locale === 'es' || targetSub?.locale === 'en' ? targetSub.locale : null;

    const emailRes = await sendAdminAccessConfirmationEmail({
      to: targetUserData.user.email,
      locale: subLocale,
      isNewUser: false,
    });

    if (!emailRes.ok) {
      return jsonResponse(
        { ok: false, error: emailRes.error ?? 'Failed to send confirmation email' },
        500
      );
    }

    return jsonResponse({
      ok: true,
      email: targetUserData.user.email,
      emailSent: true,
    });
  }

  if (action === 'delete_user') {
    if (targetUserId === caller.id) {
      return jsonResponse({ error: 'Cannot delete your own Super Admin account' }, 400);
    }
    const { data: targetSub } = await supabaseAdmin
      .from('user_subscriptions')
      .select('is_super_admin')
      .eq('user_id', targetUserId)
      .maybeSingle<{ is_super_admin: boolean }>();

    if (targetSub?.is_super_admin) {
      return jsonResponse(
        { error: 'Revoke Super Admin privileges before deleting this user' },
        400
      );
    }

    await supabaseAdmin.from('deferred_plans').delete().eq('user_id', targetUserId);
    await supabaseAdmin.from('user_vaults').delete().eq('user_id', targetUserId);
    await supabaseAdmin.from('user_sessions').delete().eq('user_id', targetUserId);
    await supabaseAdmin.from('user_subscriptions').delete().eq('user_id', targetUserId);

    const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);
    if (delErr) return jsonResponse({ error: delErr.message }, 500);
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: `Unknown action: ${action}` }, 400);
});


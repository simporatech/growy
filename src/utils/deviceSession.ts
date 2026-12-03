import { getPlanLimits, PlanTier } from '../config/plans';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type DeviceType = 'mobile' | 'tablet' | 'desktop';

export interface DeviceMetadata {
  deviceId: string;
  deviceName: string;
  deviceType: DeviceType;
  browser: string;
  os: string;
}

export interface UserDeviceSession {
  id: string;
  user_id: string;
  device_id: string;
  device_name: string;
  device_type: DeviceType;
  browser: string;
  os: string;
  last_active_at: string;
  created_at: string;
}

export const MAX_ACTIVE_DEVICES = 5;
const DEVICE_ID_KEY = 'growy_device_id';

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.trim().length > 0) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `dev_${Date.now()}`;
  }
}

export function parseDeviceMetadata(): DeviceMetadata {
  const deviceId = getOrCreateDeviceId();
  if (typeof navigator === 'undefined') {
    return {
      deviceId,
      deviceName: 'Browser on Desktop',
      deviceType: 'desktop',
      browser: 'Browser',
      os: 'Desktop',
    };
  }

  const ua = navigator.userAgent || '';
  const hasBraveObj = typeof (navigator as Navigator & { brave?: unknown }).brave !== 'undefined';

  // Browser detection
  let browser = 'Browser';
  if (hasBraveObj || /Brave/i.test(ua)) {
    browser = 'Brave';
  } else if (/EdgA?|Edge/i.test(ua)) {
    browser = 'Edge';
  } else if (/OPR|Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/CriOS|Chrome/i.test(ua) && !/Edg/i.test(ua)) {
    browser = 'Chrome';
  } else if (/FxiOS|Firefox/i.test(ua)) {
    browser = 'Firefox';
  } else if (/Safari/i.test(ua) && !/Chrome|Chromium/i.test(ua)) {
    browser = 'Safari';
  }

  // OS & device type detection
  let os = 'Desktop';
  let deviceType: DeviceType = 'desktop';

  const isIpad =
    /iPad/i.test(ua) ||
    (/Macintosh/i.test(ua) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);

  if (isIpad) {
    os = 'iPadOS';
    deviceType = 'tablet';
  } else if (/iPhone|iPod/i.test(ua)) {
    os = 'iOS';
    deviceType = 'mobile';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
    deviceType = /Mobile/i.test(ua) ? 'mobile' : 'tablet';
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    os = 'macOS';
    deviceType = 'desktop';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
    deviceType = 'desktop';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
    deviceType = 'desktop';
  }

  return {
    deviceId,
    deviceName: `${browser} on ${os}`,
    deviceType,
    browser,
    os,
  };
}

export async function fetchUserSessions(userId: string): Promise<UserDeviceSession[]> {
  if (!isSupabaseConfigured || !supabase) return [];

  const { data, error } = await supabase
    .from('user_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('last_active_at', { ascending: false });

  if (error || !data) {
    return [];
  }
  return data as UserDeviceSession[];
}

export async function fetchEffectivePlanEntitlement(userId: string): Promise<{
  maxDevices: number;
  cloudSyncAllowed: boolean;
  effectiveTier: PlanTier;
  resolved: boolean;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      maxDevices: getPlanLimits('free').maxDevices,
      cloudSyncAllowed: false,
      effectiveTier: 'free',
      resolved: true,
    };
  }
  const { data, error } = await supabase
    .from('user_subscriptions')
    .select('plan_tier, status, is_lifetime, paddle_subscription_id, grace_period_ends_at')
    .eq('user_id', userId)
    .maybeSingle<{
      plan_tier: PlanTier;
      status: string;
      is_lifetime?: boolean;
      paddle_subscription_id?: string | null;
      grace_period_ends_at?: string | null;
    }>();

  if (error) {
    // Fail-open on device limit when subscription lookup transiently fails so paid/trial/lifetime users are not falsely blocked
    return {
      maxDevices: getPlanLimits('pro').maxDevices,
      cloudSyncAllowed: false,
      effectiveTier: 'pro',
      resolved: false,
    };
  }
  if (!data) {
    return {
      maxDevices: getPlanLimits('free').maxDevices,
      cloudSyncAllowed: false,
      effectiveTier: 'free',
      resolved: true,
    };
  }
  if (data.is_lifetime || data.paddle_subscription_id?.startsWith('lifetime_')) {
    return {
      maxDevices: getPlanLimits('pro').maxDevices,
      cloudSyncAllowed: true,
      effectiveTier: 'pro',
      resolved: true,
    };
  }
  const graceActive =
    data.status === 'past_due' &&
    Boolean(data.grace_period_ends_at) &&
    Date.parse(data.grace_period_ends_at ?? '') > Date.now();
  const activeTier: PlanTier =
    data.status === 'active' || data.status === 'trialing' || graceActive
      ? data.plan_tier
      : 'free';
  return {
    maxDevices: getPlanLimits(activeTier).maxDevices,
    cloudSyncAllowed: activeTier !== 'free',
    effectiveTier: activeTier,
    resolved: true,
  };
}

export async function fetchEffectiveMaxDevices(userId: string): Promise<{
  maxDevices: number;
  resolved: boolean;
}> {
  const ent = await fetchEffectivePlanEntitlement(userId);
  return { maxDevices: ent.maxDevices, resolved: ent.resolved };
}

export async function registerOrTouchDeviceSession(userId: string): Promise<{
  allowed: boolean;
  sessions: UserDeviceSession[];
  maxDevices: number;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { allowed: true, sessions: [], maxDevices: getPlanLimits('free').maxDevices };
  }

  const { maxDevices, resolved } = await fetchEffectiveMaxDevices(userId);
  if (!resolved) {
    return { allowed: true, sessions: [], maxDevices };
  }
  const meta = parseDeviceMetadata();
  const { data: existingRows, error: fetchError } = await supabase
    .from('user_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('last_active_at', { ascending: false });

  // Fail-open if offline or table is unavailable so local-first still works
  if (fetchError || !existingRows) {
    return { allowed: true, sessions: [], maxDevices };
  }

  const sessions = existingRows as UserDeviceSession[];
  const nowIso = new Date().toISOString();
  const currentRow = sessions.find((s) => s.device_id === meta.deviceId);

  if (currentRow) {
    // Even on existing device, if user downgraded and has > maxDevices, enforce when > maxDevices?
    // Keep existing device allowed if within limit or already registered; only block new devices >= maxDevices.
    await supabase
      .from('user_sessions')
      .update({
        device_name: meta.deviceName,
        device_type: meta.deviceType,
        browser: meta.browser,
        os: meta.os,
        last_active_at: nowIso,
      })
      .eq('user_id', userId)
      .eq('device_id', meta.deviceId);

    const updated = sessions
      .map((s) =>
        s.device_id === meta.deviceId
          ? {
              ...s,
              device_name: meta.deviceName,
              device_type: meta.deviceType,
              browser: meta.browser,
              os: meta.os,
              last_active_at: nowIso,
            }
          : s
      )
      .sort((a, b) => Date.parse(b.last_active_at) - Date.parse(a.last_active_at));

    return { allowed: true, sessions: updated, maxDevices };
  }

  if (sessions.length >= maxDevices) {
    return { allowed: false, sessions, maxDevices };
  }

  const { data: inserted, error: insertError } = await supabase
    .from('user_sessions')
    .upsert(
      {
        user_id: userId,
        device_id: meta.deviceId,
        device_name: meta.deviceName,
        device_type: meta.deviceType,
        browser: meta.browser,
        os: meta.os,
        last_active_at: nowIso,
      },
      { onConflict: 'user_id,device_id' }
    )
    .select('*')
    .maybeSingle<UserDeviceSession>();

  if (insertError) {
    return { allowed: true, sessions, maxDevices };
  }

  return {
    allowed: true,
    sessions: inserted ? [inserted, ...sessions] : sessions,
    maxDevices,
  };
}

/**
 * Returns `false` ONLY when Supabase confirms the current device row was deleted.
 * Returns `true` when valid, offline, or in local-only mode.
 */
export async function verifyCurrentDeviceSession(userId: string): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return true;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;

  const deviceId = getOrCreateDeviceId();
  const { data, error } = await supabase
    .from('user_sessions')
    .select('id')
    .eq('user_id', userId)
    .eq('device_id', deviceId)
    .maybeSingle();

  if (error) return true;
  if (!data) return false;

  // Lightly touch last_active_at
  void supabase
    .from('user_sessions')
    .update({ last_active_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('device_id', deviceId);

  return true;
}

export async function revokeDeviceSession(userId: string, deviceId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase
    .from('user_sessions')
    .delete()
    .eq('user_id', userId)
    .eq('device_id', deviceId);
  if (error) throw error;
}

export async function revokeOtherDeviceSessions(userId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  const currentDeviceId = getOrCreateDeviceId();
  const { error } = await supabase
    .from('user_sessions')
    .delete()
    .eq('user_id', userId)
    .neq('device_id', currentDeviceId);
  if (error) throw error;
  await supabase.auth.signOut({ scope: 'others' });
}


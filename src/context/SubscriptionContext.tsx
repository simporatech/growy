import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  BillingCycle,
  computeOverQuotaLocks,
  getLimitForResource,
  getPlanLimits,
  LockableResource,
  OverQuotaLocks,
  PlanLimits,
  PlanResource,
  PlanTier,
  SubscriptionStatus,
} from '../config/plans';
import { useAuth } from './AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatDateYYYYMMDD } from '../utils/localeDetection';
import { setOnPaddleCheckoutCompleted } from '../utils/paddle';

interface UserSubscriptionRow {
  user_id: string;
  plan_tier: PlanTier;
  billing_cycle: BillingCycle | null;
  status: SubscriptionStatus;
  paddle_customer_id: string | null;
  paddle_subscription_id: string | null;
  paddle_price_id: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  cancel_at_period_end?: boolean;
  canceled_at?: string | null;
  grace_period_ends_at?: string | null;
  is_lifetime?: boolean;
  is_super_admin?: boolean;
  username?: string | null;
  completed_tours?: string[] | null;
  ai_questions_used: number;
  ai_questions_reset_at: string;
}

export interface PlanUsage {
  accounts: number;
  monthlyTransactions: number;
  budgets: number;
  goals: number;
  recurring: number;
  deferred: number;
  loans: number;
  aiQuestions: number;
}

interface SubscriptionContextValue {
  tier: PlanTier;
  rawTier: PlanTier;
  status: SubscriptionStatus;
  billingCycle: BillingCycle | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  gracePeriodEndsAt: string | null;
  graceDaysLeft: number | null;
  isLifetime: boolean;
  isSuperAdmin: boolean;
  username: string;
  updateUsername: (nextUsername: string) => Promise<{ ok: boolean; error?: string }>;
  hasPaddleCustomer: boolean;
  hasPaddleSubscription: boolean;
  limits: PlanLimits;
  usage: PlanUsage;
  lockedIds: OverQuotaLocks;
  isItemLocked: (resource: LockableResource, id: string) => boolean;
  canExport: boolean;
  trialDaysLeft: number | null;
  isLoading: boolean;
  hasLoadedSubscription: boolean;
  completedTours: PlanTier[];
  markToursCompleted: (tours: PlanTier[]) => Promise<void>;
  tourReplayNonce: number;
  triggerTourReplay: () => void;
  canCreate: (resource: PlanResource) => boolean;
  consumeAiQuestion: () => Promise<{ allowed: boolean; used: number; limit: number | null }>;
  cancelSubscription: () => Promise<{ ok: boolean; error?: string }>;
  resumeSubscription: () => Promise<{ ok: boolean; error?: string }>;
  openBillingPortal: () => Promise<{ ok: boolean; error?: string }>;
  upgradeModalOpen: boolean;
  upgradeReason: string | null;
  openUpgradeModal: (reason?: string) => void;
  closeUpgradeModal: () => void;
  refreshSubscription: () => Promise<void>;
}

const SubscriptionContext = createContext<SubscriptionContextValue | undefined>(undefined);

const LOCAL_AI_QUOTA_PREFIX = 'growy_ai_quota_v1_';
const LOCAL_TOURS_PREFIX = 'growy_completed_tours_v1_';

function readLocalCompletedTours(userId: string): PlanTier[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_TOURS_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((t): t is PlanTier => t === 'free' || t === 'plus' || t === 'pro');
  } catch {
    return [];
  }
}

function writeLocalCompletedTours(userId: string, tours: PlanTier[]): void {
  try {
    localStorage.setItem(`${LOCAL_TOURS_PREFIX}${userId}`, JSON.stringify(tours));
  } catch {
    // ignore storage quota errors
  }
}

function readLocalAiQuota(userId: string): { monthKey: string; used: number } {
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  try {
    const raw = localStorage.getItem(`${LOCAL_AI_QUOTA_PREFIX}${userId}`);
    if (!raw) return { monthKey, used: 0 };
    const parsed = JSON.parse(raw) as { monthKey?: string; used?: number };
    if (parsed.monthKey === monthKey && typeof parsed.used === 'number') {
      return { monthKey, used: parsed.used };
    }
    return { monthKey, used: 0 };
  } catch {
    return { monthKey, used: 0 };
  }
}

function writeLocalAiQuota(userId: string, monthKey: string, used: number): void {
  try {
    localStorage.setItem(`${LOCAL_AI_QUOTA_PREFIX}${userId}`, JSON.stringify({ monthKey, used }));
  } catch {
    // ignore storage quota errors
  }
}

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const { user, deviceLimitState } = useAuth();
  const targetUserId = user?.id ?? deviceLimitState?.userId ?? null;
  const [row, setRow] = useState<UserSubscriptionRow | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [localAiUsed, setLocalAiUsed] = useState(0);
  const [localCompletedTours, setLocalCompletedTours] = useState<PlanTier[]>([]);
  const [tourReplayNonce, setTourReplayNonce] = useState(0);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);

  const refreshSubscription = useCallback(async () => {
    if (!targetUserId) {
      setRow(null);
      setLoadedUserId(null);
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setLocalAiUsed(readLocalAiQuota(targetUserId).used);
      setLocalCompletedTours(readLocalCompletedTours(targetUserId));
      setRow(null);
      setLoadedUserId(targetUserId);
      return;
    }

    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('user_subscriptions')
        .select('*')
        .eq('user_id', targetUserId)
        .maybeSingle<UserSubscriptionRow>();

      if (!error && data) {
        setRow(data);
        // Backfill username from auth metadata if user just signed up & confirmed email
        if (!data.username && user?.id) {
          const { data: authData } = await supabase.auth.getUser();
          const metaUsername =
            typeof authData?.user?.user_metadata?.username === 'string'
              ? authData.user.user_metadata.username.trim().toLowerCase()
              : '';
          if (metaUsername) {
            const { data: saved } = await supabase.rpc('update_own_username', {
              p_username: metaUsername,
            });
            if (typeof saved === 'string') {
              setRow({ ...data, username: saved });
            }
          }
        }
      } else {
        setRow(null);
      }
      setLoadedUserId(targetUserId);
    } finally {
      setIsLoading(false);
    }
  }, [targetUserId]);

  useEffect(() => {
    void refreshSubscription();
    if (user?.id && isSupabaseConfigured && supabase) {
      void supabase.rpc('touch_user_activity');
    }
  }, [refreshSubscription, targetUserId]);

  useEffect(() => {
    setOnPaddleCheckoutCompleted(() => {
      // Poll briefly after Paddle checkout completes so webhook upsert is reflected
      void refreshSubscription();
      window.setTimeout(() => void refreshSubscription(), 1800);
      window.setTimeout(() => void refreshSubscription(), 4000);
      setUpgradeModalOpen(false);
      setUpgradeReason(null);
    });
    return () => setOnPaddleCheckoutCompleted(null);
  }, [refreshSubscription]);

  const isLifetime =
    Boolean(row?.is_lifetime) || Boolean(row?.paddle_subscription_id?.startsWith('lifetime_'));
  const isSuperAdmin = Boolean(row?.is_super_admin);
  const rawTier: PlanTier = isLifetime ? 'pro' : (row?.plan_tier ?? 'free');
  const status: SubscriptionStatus = isLifetime ? 'active' : (row?.status ?? 'active');
  const cancelAtPeriodEnd = isLifetime ? false : Boolean(row?.cancel_at_period_end);
  const gracePeriodEndsAt = isLifetime ? null : (row?.grace_period_ends_at ?? null);
  const graceDaysLeft = useMemo(() => {
    if (isLifetime || status !== 'past_due' || !gracePeriodEndsAt) return null;
    const ms = Date.parse(gracePeriodEndsAt) - Date.now();
    if (!Number.isFinite(ms) || ms <= 0) return 0;
    return Math.max(1, Math.ceil(ms / 86400000));
  }, [isLifetime, status, gracePeriodEndsAt]);

  const graceActive = status === 'past_due' && graceDaysLeft !== null && graceDaysLeft > 0;
  const isEntitled = isLifetime || status === 'active' || status === 'trialing' || graceActive;
  const tier: PlanTier = isEntitled ? rawTier : 'free';
  const limits = useMemo(() => getPlanLimits(tier), [tier]);
  const canExport = tier !== 'free';
  const trialDaysLeft = useMemo(() => {
    if (status !== 'trialing' || !row?.trial_ends_at) return null;
    const ms = Date.parse(row.trial_ends_at) - Date.now();
    if (!Number.isFinite(ms) || ms <= 0) return 0;
    return Math.max(1, Math.ceil(ms / 86400000));
  }, [status, row?.trial_ends_at]);

  const lockedIds = useMemo(
    () => computeOverQuotaLocks(user?.data, tier),
    [user?.data, tier]
  );

  const isItemLocked = useCallback(
    (resource: LockableResource, id: string): boolean => lockedIds[resource].has(id),
    [lockedIds]
  );

  const aiQuestionsUsed = useMemo(() => {
    if (!isSupabaseConfigured || !supabase) {
      return localAiUsed;
    }
    if (!row) return 0;
    const resetMs = Date.parse(row.ai_questions_reset_at) || 0;
    if (resetMs > 0 && Date.now() >= resetMs) return 0;
    return row.ai_questions_used ?? 0;
  }, [row, localAiUsed]);

  const usage: PlanUsage = useMemo(() => {
    if (!user) {
      return {
        accounts: 0,
        monthlyTransactions: 0,
        budgets: 0,
        goals: 0,
        recurring: 0,
        deferred: 0,
        loans: 0,
        aiQuestions: 0,
      };
    }

    const currentMonthPrefix = formatDateYYYYMMDD(new Date(), user.preferences.timezone).slice(0, 7);
    const monthlyTransactions = user.data.transactions.filter((tx) =>
      tx.date.startsWith(currentMonthPrefix)
    ).length;

    const budgets = user.data.budgets.filter((b) => b.kind === 'expense').length;
    const goals = user.data.budgets.filter((b) => b.kind === 'income').length;
    const recurring = user.data.subscriptions.filter((s) => s.isActive).length;
    const deferred = (user.data.deferredPlans ?? []).length;
    const loans = (user.data.loans ?? []).filter((l) => l.paidAmount < l.principalAmount).length;

    return {
      accounts: user.data.accounts.filter((a) => !a.isSystem).length,
      monthlyTransactions,
      budgets,
      goals,
      recurring,
      deferred,
      loans,
      aiQuestions: aiQuestionsUsed,
    };
  }, [user, aiQuestionsUsed]);

  const canCreate = useCallback(
    (resource: PlanResource): boolean => {
      const limit = getLimitForResource(tier, resource);
      if (!Number.isFinite(limit)) return true;
      if (limit <= 0) return false;

      switch (resource) {
        case 'accounts':
          return usage.accounts < limit;
        case 'monthlyTransactions':
          return usage.monthlyTransactions < limit;
        case 'budgets':
          return usage.budgets < limit;
        case 'goals':
          return usage.goals < limit;
        case 'recurring':
          return usage.recurring < limit;
        case 'deferred':
          return usage.deferred < limit;
        case 'loans':
          return usage.loans < limit;
        case 'aiQuestions':
          return usage.aiQuestions < limit;
        case 'devices':
          return true;
      }
    },
    [tier, usage]
  );

  const consumeAiQuestion = useCallback(async (): Promise<{
    allowed: boolean;
    used: number;
    limit: number | null;
  }> => {
    const limitVal = Number.isFinite(limits.maxAiQuestionsPerMonth)
      ? limits.maxAiQuestionsPerMonth
      : null;

    if (!user?.id) {
      return { allowed: false, used: 0, limit: limitVal };
    }

    if (!isSupabaseConfigured || !supabase) {
      const current = readLocalAiQuota(user.id);
      if (limitVal !== null && current.used >= limitVal) {
        setLocalAiUsed(current.used);
        return { allowed: false, used: current.used, limit: limitVal };
      }
      const nextUsed = current.used + 1;
      writeLocalAiQuota(user.id, current.monthKey, nextUsed);
      setLocalAiUsed(nextUsed);
      return { allowed: true, used: nextUsed, limit: limitVal };
    }

    const { data, error } = await supabase.rpc('increment_ai_usage');
    if (error || !data) {
      // Fallback if RPC not yet deployed
      const allowed = limitVal === null || aiQuestionsUsed < limitVal;
      return { allowed, used: aiQuestionsUsed, limit: limitVal };
    }

    const parsed = data as { allowed: boolean; used: number; limit: number | null };
    setRow((prev) =>
      prev
        ? { ...prev, ai_questions_used: parsed.used }
        : prev
    );
    return parsed;
  }, [user?.id, limits.maxAiQuestionsPerMonth, aiQuestionsUsed]);

  const openUpgradeModal = useCallback((reason?: string) => {
    setUpgradeReason(reason ?? null);
    setUpgradeModalOpen(true);
  }, []);

  const closeUpgradeModal = useCallback(() => {
    setUpgradeModalOpen(false);
    setUpgradeReason(null);
  }, []);

  const invokeManageSubscription = useCallback(
    async (action: 'cancel' | 'resume' | 'portal'): Promise<{ ok: boolean; url?: string; error?: string }> => {
      if (!isSupabaseConfigured || !supabase || !user?.id) {
        return { ok: false, error: 'Cloud billing is not configured.' };
      }
      const { data, error } = await supabase.functions.invoke('manage-subscription', {
        body: { action },
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      const res = (data ?? {}) as { ok?: boolean; url?: string; error?: string };
      if (res.error) {
        return { ok: false, error: res.error };
      }
      if (action === 'cancel') {
        setRow((prev) =>
          prev
            ? { ...prev, cancel_at_period_end: true, canceled_at: new Date().toISOString() }
            : prev
        );
      } else if (action === 'resume') {
        setRow((prev) =>
          prev ? { ...prev, cancel_at_period_end: false, canceled_at: null } : prev
        );
      }
      await refreshSubscription();
      return { ok: true, url: res.url };
    },
    [user?.id, refreshSubscription]
  );

  const cancelSubscription = useCallback(async () => {
    const res = await invokeManageSubscription('cancel');
    return { ok: res.ok, error: res.error };
  }, [invokeManageSubscription]);

  const resumeSubscription = useCallback(async () => {
    const res = await invokeManageSubscription('resume');
    return { ok: res.ok, error: res.error };
  }, [invokeManageSubscription]);

  const openBillingPortal = useCallback(async () => {
    const res = await invokeManageSubscription('portal');
    if (res.ok && res.url && typeof window !== 'undefined') {
      window.open(res.url, '_blank', 'noopener,noreferrer');
    }
    return { ok: res.ok, error: res.error };
  }, [invokeManageSubscription]);

  return (
    <SubscriptionContext.Provider
      value={{
        tier,
        rawTier,
        status,
        billingCycle: row?.billing_cycle ?? null,
        trialEndsAt: row?.trial_ends_at ?? null,
        currentPeriodEnd: row?.current_period_end ?? null,
        cancelAtPeriodEnd,
        gracePeriodEndsAt,
        graceDaysLeft,
        isLifetime,
        isSuperAdmin,
        username: row?.username?.trim() || user?.email || '',
        updateUsername: async (nextUsername: string) => {
          if (!isSupabaseConfigured || !supabase || !user?.id) {
            return { ok: false, error: 'auth.errorGeneric' };
          }
          const { data: saved, error: rpcErr } = await supabase.rpc('update_own_username', {
            p_username: nextUsername,
          });
          if (rpcErr) {
            const msg = rpcErr.message.toUpperCase();
            if (msg.includes('USERNAME_TAKEN')) {
              return { ok: false, error: 'auth.errorUsernameTaken' };
            }
            if (msg.includes('INVALID_USERNAME')) {
              return { ok: false, error: 'auth.errorInvalidUsername' };
            }
            return { ok: false, error: rpcErr.message || 'auth.errorGeneric' };
          }
          const normalizedSaved = typeof saved === 'string' ? saved : nextUsername.trim().toLowerCase();
          setRow((prev) => (prev ? { ...prev, username: normalizedSaved } : prev));
          void supabase.auth.updateUser({ data: { username: normalizedSaved } }).catch(() => {});
          return { ok: true };
        },
        hasPaddleCustomer: !isLifetime && Boolean(row?.paddle_customer_id),
        hasPaddleSubscription: !isLifetime && Boolean(row?.paddle_subscription_id),
        limits,
        usage,
        lockedIds,
        isItemLocked,
        canExport,
        trialDaysLeft,
        isLoading,
        canCreate,
        consumeAiQuestion,
        cancelSubscription,
        resumeSubscription,
        openBillingPortal,
        hasLoadedSubscription: Boolean(targetUserId && loadedUserId === targetUserId && !isLoading),
        completedTours: useMemo(() => {
          if (!isSupabaseConfigured || !supabase) return localCompletedTours;
          const raw = row?.completed_tours ?? [];
          return raw.filter((t): t is PlanTier => t === 'free' || t === 'plus' || t === 'pro');
        }, [row?.completed_tours, localCompletedTours]),
        markToursCompleted: async (tours: PlanTier[]) => {
          const unique = Array.from(new Set(tours));
          if (unique.length === 0) return;

          if (!isSupabaseConfigured || !supabase) {
            if (!targetUserId) return;
            const merged = Array.from(new Set([...localCompletedTours, ...unique]));
            setLocalCompletedTours(merged);
            writeLocalCompletedTours(targetUserId, merged);
            return;
          }

          setRow((prev) => {
            if (!prev) return prev;
            const current = Array.isArray(prev.completed_tours) ? prev.completed_tours : [];
            const next = Array.from(new Set([...current, ...unique]));
            return { ...prev, completed_tours: next };
          });

          for (const tourKey of unique) {
            const { data } = await supabase.rpc('complete_user_tour', { p_tour: tourKey });
            if (Array.isArray(data)) {
              setRow((prev) =>
                prev ? { ...prev, completed_tours: data as string[] } : prev
              );
            }
          }
        },
        tourReplayNonce,
        triggerTourReplay: () => setTourReplayNonce((n) => n + 1),
        upgradeModalOpen,
        upgradeReason,
        openUpgradeModal,
        closeUpgradeModal,
        refreshSubscription,
      }}
    >
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription(): SubscriptionContextValue {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) {
    throw new Error('useSubscription must be used within a SubscriptionProvider');
  }
  return ctx;
}


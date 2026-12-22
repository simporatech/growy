import type { UserFinancialData } from '../context/AuthContext';

export type PlanTier = 'free' | 'plus' | 'pro';
export type BillingCycle = 'monthly' | 'yearly';
export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'paused';

export type LockableResource = 'accounts' | 'budgets' | 'goals' | 'recurring' | 'deferred' | 'loans';

export interface OverQuotaLocks {
  accounts: Set<string>;
  budgets: Set<string>;
  goals: Set<string>;
  recurring: Set<string>;
  deferred: Set<string>;
  loans: Set<string>;
}

export type PlanResource =
  | 'accounts'
  | 'monthlyTransactions'
  | 'budgets'
  | 'goals'
  | 'recurring'
  | 'deferred'
  | 'loans'
  | 'aiQuestions'
  | 'devices';

export interface PlanLimits {
  maxAccounts: number;
  maxMonthlyTransactions: number;
  maxBudgets: number;
  maxGoals: number;
  maxRecurring: number;
  maxDeferred: number;
  maxLoans: number;
  maxAiQuestionsPerMonth: number;
  maxDevices: number;
}

export interface PlanDefinition {
  tier: PlanTier;
  monthlyPriceUsd: number;
  yearlyPriceUsd: number;
  trialDays: number;
  limits: PlanLimits;
}

export const PLAN_DEFINITIONS: Record<PlanTier, PlanDefinition> = {
  free: {
    tier: 'free',
    monthlyPriceUsd: 0,
    yearlyPriceUsd: 0,
    trialDays: 0,
    limits: {
      maxAccounts: 4,
      maxMonthlyTransactions: 40,
      maxBudgets: 10,
      maxGoals: 4,
      maxRecurring: 0,
      maxDeferred: 0,
      maxLoans: 0,
      maxAiQuestionsPerMonth: 5,
      maxDevices: 1,
    },
  },
  plus: {
    tier: 'plus',
    monthlyPriceUsd: 4.99,
    yearlyPriceUsd: 39.99,
    trialDays: 0,
    limits: {
      maxAccounts: 8,
      maxMonthlyTransactions: 300,
      maxBudgets: 25,
      maxGoals: 10,
      maxRecurring: 8,
      maxDeferred: 8,
      maxLoans: 5,
      maxAiQuestionsPerMonth: 50,
      maxDevices: 3,
    },
  },
  pro: {
    tier: 'pro',
    monthlyPriceUsd: 9.99,
    yearlyPriceUsd: 79.99,
    trialDays: 30,
    limits: {
      maxAccounts: Infinity,
      maxMonthlyTransactions: Infinity,
      maxBudgets: Infinity,
      maxGoals: Infinity,
      maxRecurring: Infinity,
      maxDeferred: Infinity,
      maxLoans: Infinity,
      maxAiQuestionsPerMonth: Infinity,
      maxDevices: 5,
    },
  },
};

export function getPlanLimits(tier: PlanTier): PlanLimits {
  return PLAN_DEFINITIONS[tier].limits;
}

export function getLimitForResource(tier: PlanTier, resource: PlanResource): number {
  const limits = getPlanLimits(tier);
  switch (resource) {
    case 'accounts':
      return limits.maxAccounts;
    case 'monthlyTransactions':
      return limits.maxMonthlyTransactions;
    case 'budgets':
      return limits.maxBudgets;
    case 'goals':
      return limits.maxGoals;
    case 'recurring':
      return limits.maxRecurring;
    case 'deferred':
      return limits.maxDeferred;
    case 'loans':
      return limits.maxLoans;
    case 'aiQuestions':
      return limits.maxAiQuestionsPerMonth;
    case 'devices':
      return limits.maxDevices;
  }
}

function cleanEnvValue(value: string | undefined): string {
  if (!value) return '';
  return value.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
}

export function getPaddlePriceId(tier: 'plus' | 'pro', cycle: BillingCycle): string {
  if (tier === 'plus') {
    return cleanEnvValue(
      cycle === 'yearly'
        ? import.meta.env.VITE_PADDLE_PRICE_PLUS_YEARLY
        : import.meta.env.VITE_PADDLE_PRICE_PLUS_MONTHLY
    );
  }
  return cleanEnvValue(
    cycle === 'yearly'
      ? import.meta.env.VITE_PADDLE_PRICE_PRO_YEARLY
      : import.meta.env.VITE_PADDLE_PRICE_PRO_MONTHLY
  );
}

function getLockedIdsForList<T extends { id: string; createdAt?: string }>(
  items: T[],
  limit: number
): Set<string> {
  if (!Number.isFinite(limit)) return new Set();
  if (limit <= 0) return new Set(items.map((item) => item.id));
  if (items.length <= limit) return new Set();

  const sortedOldestFirst = [...items].sort((a, b) => {
    const aMs = a.createdAt ? Date.parse(a.createdAt) || 0 : 0;
    const bMs = b.createdAt ? Date.parse(b.createdAt) || 0 : 0;
    return aMs - bMs;
  });

  return new Set(sortedOldestFirst.slice(limit).map((item) => item.id));
}

export function computeOverQuotaLocks(
  data: UserFinancialData | undefined,
  tier: PlanTier
): OverQuotaLocks {
  if (!data) {
    return {
      accounts: new Set(),
      budgets: new Set(),
      goals: new Set(),
      recurring: new Set(),
      deferred: new Set(),
      loans: new Set(),
    };
  }

  const limits = getPlanLimits(tier);
  return {
    accounts: getLockedIdsForList(
      data.accounts.filter((a) => !a.isSystem),
      limits.maxAccounts
    ),
    budgets: getLockedIdsForList(
      data.budgets.filter((b) => b.kind === 'expense'),
      limits.maxBudgets
    ),
    goals: getLockedIdsForList(
      data.budgets.filter((b) => b.kind === 'income'),
      limits.maxGoals
    ),
    recurring: getLockedIdsForList(
      data.subscriptions.filter((s) => s.isActive),
      limits.maxRecurring
    ),
    deferred: getLockedIdsForList(data.deferredPlans ?? [], limits.maxDeferred),
    loans: getLockedIdsForList(
      (data.loans ?? []).filter((l) => l.paidAmount < l.principalAmount),
      limits.maxLoans
    ),
  };
}

export const TIER_RANK: Record<PlanTier, number> = {
  free: 0,
  plus: 1,
  pro: 2,
};


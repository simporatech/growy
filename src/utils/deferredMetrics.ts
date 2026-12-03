import {
  Account,
  DeferredFrequency,
  DeferredPlan,
  Transaction,
} from '../types/finance';
import { getTodayLocalDateString, parseLocalDate } from './transactionMetrics';
import { formatDateYYYYMMDD } from './localeDetection';

export const DEFERRED_SYSTEM_ACCOUNT_ID = 'sys_deferred_balance';

export function isDeferredSystemAccount(account: Pick<Account, 'isSystem' | 'systemType'>): boolean {
  return Boolean(account.isSystem && account.systemType === 'deferred');
}

export function getDeferredSystemAccountName(locale: 'en' | 'es'): string {
  return locale === 'es' ? 'Saldo Diferido (Sistema)' : 'Deferred Balance (System)';
}

export function ensureDeferredSystemAccount(
  accounts: Account[],
  currency: string,
  locale: 'en' | 'es' = 'en'
): Account[] {
  const existing = accounts.find((a) => isDeferredSystemAccount(a));
  if (existing) return accounts;

  const sysAccount: Account = {
    id: DEFERRED_SYSTEM_ACCOUNT_ID,
    name: getDeferredSystemAccountName(locale),
    type: 'other',
    currency: currency || 'USD',
    initialBalance: 0,
    color: '#97f2cc',
    iconId: 'layers',
    isSystem: true,
    systemType: 'deferred',
    createdAt: new Date(0).toISOString(),
  };

  return [...accounts, sysAccount];
}

/**
 * Exact cent remainder rule:
 * baseCents = Math.floor(totalCents / N)
 * final installment = totalCents - baseCents * (N - 1)
 */
export function splitAmountIntoInstallments(totalAmount: number, count: number): number[] {
  const safeCount = Math.max(2, Math.floor(count));
  const totalCents = Math.max(0, Math.round(totalAmount * 100));
  const baseCents = Math.floor(totalCents / safeCount);
  const finalCents = totalCents - baseCents * (safeCount - 1);

  return Array.from({ length: safeCount }, (_, idx) =>
    (idx === safeCount - 1 ? finalCents : baseCents) / 100
  );
}

export function computeInstallmentDates(
  startDate: string,
  count: number,
  frequency: DeferredFrequency,
  customDays = 30
): string[] {
  const safeCount = Math.max(2, Math.floor(count));
  const start = parseLocalDate(startDate);
  const startDay = start.getDate();
  const dates: string[] = [];

  for (let i = 0; i < safeCount; i++) {
    if (i === 0) {
      dates.push(formatDateYYYYMMDD(start));
      continue;
    }
    const next = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    if (frequency === 'weekly') {
      next.setDate(start.getDate() + i * 7);
    } else if (frequency === 'biweekly') {
      next.setDate(start.getDate() + i * 14);
    } else if (frequency === 'monthly') {
      const targetMonth = start.getMonth() + i;
      next.setMonth(targetMonth, 1);
      const maxDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
      next.setDate(Math.min(startDay, maxDay));
    } else if (frequency === 'quarterly') {
      const targetMonth = start.getMonth() + i * 3;
      next.setMonth(targetMonth, 1);
      const maxDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
      next.setDate(Math.min(startDay, maxDay));
    } else {
      const step = Math.max(1, Math.floor(customDays || 30));
      next.setDate(start.getDate() + i * step);
    }
    dates.push(formatDateYYYYMMDD(next));
  }

  return dates;
}

export interface CreateDeferredBundleInput {
  id: string;
  kind: 'expense' | 'income';
  name: string;
  totalAmount: number;
  accountId: string;
  accountCurrency: string;
  systemAccountId: string;
  systemCurrency: string;
  categoryId?: string;
  installmentCount: number;
  frequency: DeferredFrequency;
  customDays?: number;
  startDate: string;
  iconId: string;
  color: string;
  description?: string;
  globalCurrency: string;
  convertBetween: (amount: number, from: string, to: string) => number;
  timeZone?: string;
}

export function createDeferredPlanBundle(input: CreateDeferredBundleInput): {
  plan: DeferredPlan;
  transactions: Transaction[];
} {
  const nowIso = new Date().toISOString();
  const todayStr = getTodayLocalDateString(input.timeZone);
  const plan: DeferredPlan = {
    id: input.id,
    kind: input.kind,
    name: input.name.trim(),
    totalAmount: input.totalAmount,
    currency: input.accountCurrency,
    accountId: input.accountId,
    categoryId: input.categoryId,
    installmentCount: input.installmentCount,
    frequency: input.frequency,
    customDays: input.frequency === 'custom' ? input.customDays : undefined,
    startDate: input.startDate,
    iconId: input.iconId,
    color: input.color,
    description: input.description?.trim() || undefined,
    createdAt: nowIso,
  };

  const totalInSystem =
    input.accountCurrency === input.systemCurrency
      ? input.totalAmount
      : Number(
          input.convertBetween(
            input.totalAmount,
            input.accountCurrency,
            input.systemCurrency
          ).toFixed(2)
        );

  const installmentAmounts = splitAmountIntoInstallments(totalInSystem, input.installmentCount);
  const dates = computeInstallmentDates(
    input.startDate,
    input.installmentCount,
    input.frequency,
    input.customDays
  );

  const transactions: Transaction[] = [];

  if (input.kind === 'expense') {
    // 1. Initial transfer from real account -> Deferred Balance (System)
    transactions.push({
      id: `${plan.id}_init`,
      type: 'transfer',
      date: input.startDate,
      accountId: input.accountId,
      toAccountId: input.systemAccountId,
      amount: input.totalAmount,
      toAmount: totalInSystem,
      deferredPlanId: plan.id,
      isDeferredInitial: true,
      excludeFromCashFlow: true,
      status: 'applied',
      description: input.name.trim(),
      createdAt: nowIso,
    });
  } else {
    // 1a. Immediate cash credit into real account (excluded from day-1 earned income)
    transactions.push({
      id: `${plan.id}_init_cash`,
      type: 'income',
      date: input.startDate,
      accountId: input.accountId,
      amount: input.totalAmount,
      deferredPlanId: plan.id,
      isDeferredInitial: true,
      excludeFromCashFlow: true,
      status: 'applied',
      description: input.name.trim(),
      createdAt: nowIso,
    });
    // 1b. Matching deferred liability in Deferred Balance (System)
    transactions.push({
      id: `${plan.id}_init_sys`,
      type: 'expense',
      date: input.startDate,
      accountId: input.systemAccountId,
      amount: totalInSystem,
      deferredPlanId: plan.id,
      isDeferredInitial: true,
      excludeFromCashFlow: true,
      status: 'applied',
      description: input.name.trim(),
      createdAt: nowIso,
    });
  }

  // 2. N child installments drawn from / earned against Deferred Balance (System)
  for (let i = 0; i < input.installmentCount; i++) {
    const amt = installmentAmounts[i];
    const date = dates[i];
    const isDue = date <= todayStr;
    const globalSnap = Number(
      input.convertBetween(amt, input.systemCurrency, input.globalCurrency).toFixed(2)
    );
    transactions.push({
      id: `${plan.id}_inst_${i + 1}`,
      type: input.kind,
      date,
      accountId: input.systemAccountId,
      amount: amt,
      categoryId: input.categoryId,
      globalAmountSnapshot: globalSnap,
      snapshotCurrency: input.globalCurrency,
      deferredPlanId: plan.id,
      installmentIndex: i + 1,
      installmentTotal: input.installmentCount,
      status: isDue ? 'applied' : 'scheduled',
      description: input.name.trim(),
      createdAt: nowIso,
    });
  }

  return { plan, transactions };
}

export interface ConvertExpenseToDeferredInput {
  originalTx: Transaction;
  planId: string;
  planName: string;
  accountCurrency: string;
  systemAccountId: string;
  systemCurrency: string;
  installmentCount: number;
  frequency: DeferredFrequency;
  customDays?: number;
  installmentStartDate: string;
  iconId: string;
  color: string;
  globalCurrency: string;
  convertBetween: (amount: number, from: string, to: string) => number;
  timeZone?: string;
}

/**
 * Atomically converts a standalone Expense or Income transaction into a DeferredPlan,
 * replacing the original transaction with day-of-payment Deferred Initial entry/entries
 * (preserving real Source Account balance) and N child installments starting on
 * `installmentStartDate`.
 */
export function convertExpenseToDeferredBundle(input: ConvertExpenseToDeferredInput): {
  plan: DeferredPlan;
  transactions: Transaction[];
} {
  const { originalTx } = input;
  const kind: 'expense' | 'income' = originalTx.type === 'income' ? 'income' : 'expense';
  const nowIso = new Date().toISOString();
  const todayStr = getTodayLocalDateString(input.timeZone);
  const totalAmount = Number(originalTx.amount) || 0;

  const plan: DeferredPlan = {
    id: input.planId,
    kind,
    name: input.planName.trim(),
    totalAmount,
    currency: input.accountCurrency,
    accountId: originalTx.accountId,
    categoryId: originalTx.categoryId,
    installmentCount: input.installmentCount,
    frequency: input.frequency,
    customDays: input.frequency === 'custom' ? input.customDays : undefined,
    startDate: input.installmentStartDate,
    iconId: input.iconId,
    color: input.color,
    description: originalTx.description?.trim() || undefined,
    createdAt: nowIso,
  };

  const totalInSystem =
    input.accountCurrency === input.systemCurrency
      ? totalAmount
      : Number(
          input.convertBetween(
            totalAmount,
            input.accountCurrency,
            input.systemCurrency
          ).toFixed(2)
        );

  const installmentAmounts = splitAmountIntoInstallments(totalInSystem, input.installmentCount);
  const dates = computeInstallmentDates(
    input.installmentStartDate,
    input.installmentCount,
    input.frequency,
    input.customDays
  );

  const transactions: Transaction[] = [];

  if (kind === 'expense') {
    transactions.push({
      id: `${plan.id}_init`,
      type: 'transfer',
      date: originalTx.date,
      accountId: originalTx.accountId,
      toAccountId: input.systemAccountId,
      amount: totalAmount,
      toAmount: totalInSystem,
      deferredPlanId: plan.id,
      isDeferredInitial: true,
      excludeFromCashFlow: true,
      status: 'applied',
      description: input.planName.trim(),
      createdAt: originalTx.createdAt || nowIso,
    });
  } else {
    // 1a. Keep original cash inflow in real Source Account (excluded from day-1 earned income)
    transactions.push({
      id: `${plan.id}_init_cash`,
      type: 'income',
      date: originalTx.date,
      accountId: originalTx.accountId,
      amount: totalAmount,
      deferredPlanId: plan.id,
      isDeferredInitial: true,
      excludeFromCashFlow: true,
      status: 'applied',
      description: input.planName.trim(),
      createdAt: originalTx.createdAt || nowIso,
    });
    // 1b. Matching deferred liability in Deferred Balance (System)
    transactions.push({
      id: `${plan.id}_init_sys`,
      type: 'expense',
      date: originalTx.date,
      accountId: input.systemAccountId,
      amount: totalInSystem,
      deferredPlanId: plan.id,
      isDeferredInitial: true,
      excludeFromCashFlow: true,
      status: 'applied',
      description: input.planName.trim(),
      createdAt: originalTx.createdAt || nowIso,
    });
  }

  for (let i = 0; i < input.installmentCount; i++) {
    const amt = installmentAmounts[i];
    const date = dates[i];
    const isDue = date <= todayStr;
    const globalSnap = Number(
      input.convertBetween(amt, input.systemCurrency, input.globalCurrency).toFixed(2)
    );
    transactions.push({
      id: `${plan.id}_inst_${i + 1}`,
      type: kind,
      date,
      accountId: input.systemAccountId,
      amount: amt,
      categoryId: originalTx.categoryId,
      globalAmountSnapshot: globalSnap,
      snapshotCurrency: input.globalCurrency,
      deferredPlanId: plan.id,
      installmentIndex: i + 1,
      installmentTotal: input.installmentCount,
      status: isDue ? 'applied' : 'scheduled',
      description: input.planName.trim(),
      createdAt: nowIso,
    });
  }

  return { plan, transactions };
}

export function materializeDueDeferredTransactions(
  transactions: Transaction[],
  timeZone?: string
): { transactions: Transaction[]; changed: boolean } {
  const todayStr = getTodayLocalDateString(timeZone);
  let changed = false;
  const next = transactions.map((tx) => {
    if (tx.status === 'scheduled' && tx.date <= todayStr) {
      changed = true;
      return { ...tx, status: 'applied' as const };
    }
    return tx;
  });
  return { transactions: changed ? next : transactions, changed };
}

export interface DeferredPlanProgress {
  appliedCount: number;
  scheduledCount: number;
  totalCount: number;
  appliedAmount: number;
  remainingAmount: number;
  progressPct: number;
  nextScheduledDate: string | null;
  isCompleted: boolean;
  installments: Transaction[];
}

export function getDeferredPlanProgress(
  plan: DeferredPlan,
  transactions: Transaction[]
): DeferredPlanProgress {
  const installments = transactions
    .filter((tx) => tx.deferredPlanId === plan.id && !tx.isDeferredInitial)
    .sort((a, b) => (a.installmentIndex ?? 0) - (b.installmentIndex ?? 0));

  let appliedCount = 0;
  let scheduledCount = 0;
  let appliedAmount = 0;
  let remainingAmount = 0;
  let nextScheduledDate: string | null = null;

  for (const tx of installments) {
    const amt = Number(tx.amount) || 0;
    if (tx.status === 'scheduled') {
      scheduledCount += 1;
      remainingAmount += amt;
      if (!nextScheduledDate || tx.date < nextScheduledDate) {
        nextScheduledDate = tx.date;
      }
    } else {
      appliedCount += 1;
      appliedAmount += amt;
    }
  }

  const totalCount = installments.length || plan.installmentCount;
  const totalAmt = appliedAmount + remainingAmount;
  const progressPct = totalAmt > 0 ? (appliedAmount / totalAmt) * 100 : 100;

  return {
    appliedCount,
    scheduledCount,
    totalCount,
    appliedAmount,
    remainingAmount,
    progressPct,
    nextScheduledDate,
    isCompleted: scheduledCount === 0 && totalCount > 0,
    installments,
  };
}

export function getDeferredSystemBreakdown(
  plans: DeferredPlan[],
  transactions: Transaction[],
  convertToGlobal: (amount: number, from: string) => number,
  systemCurrency: string
): { prepaidExpensesRemaining: number; unearnedIncomePending: number } {
  let prepaidExpensesRemaining = 0;
  let unearnedIncomePending = 0;

  for (const plan of plans) {
    const progress = getDeferredPlanProgress(plan, transactions);
    const remainingGlobal = convertToGlobal(progress.remainingAmount, systemCurrency);
    if (plan.kind === 'expense') {
      prepaidExpensesRemaining += remainingGlobal;
    } else {
      unearnedIncomePending += remainingGlobal;
    }
  }

  return { prepaidExpensesRemaining, unearnedIncomePending };
}

/**
 * Rebinds `sys_deferred_balance` to `targetCurrency` and converts all system-account
 * deferred transaction amounts from the previous system currency to `targetCurrency`
 * using Growy's active FX converter, preserving exact cent totals per plan.
 */
export function convertDeferredSystemToBaseCurrency(
  accounts: Account[],
  transactions: Transaction[],
  targetCurrency: string,
  convertBetween: (amount: number, from: string, to: string) => number
): { accounts: Account[]; transactions: Transaction[]; changed: boolean } {
  const sysAccount = accounts.find((a) => isDeferredSystemAccount(a));
  if (!sysAccount) {
    return { accounts, transactions, changed: false };
  }

  const prevCurrency = sysAccount.currency || 'USD';
  if (!targetCurrency || prevCurrency === targetCurrency) {
    return { accounts, transactions, changed: false };
  }

  const round2 = (val: number) => Math.round(val * 100) / 100;
  const convertAmt = (val: number) =>
    round2(convertBetween(Number(val) || 0, prevCurrency, targetCurrency));

  const nextAccounts = accounts.map((acc) =>
    isDeferredSystemAccount(acc) ? { ...acc, currency: targetCurrency } : acc
  );

  // Track converted initial totals and non-final installment sums per plan to avoid 1-cent drift
  const planConvertedTotal = new Map<string, number>();
  const planNonFinalSum = new Map<string, number>();

  for (const tx of transactions) {
    if (!tx.deferredPlanId) continue;
    if (tx.type === 'transfer' && tx.toAccountId === sysAccount.id) {
      planConvertedTotal.set(tx.deferredPlanId, convertAmt(tx.toAmount ?? tx.amount));
    } else if (tx.isDeferredInitial && tx.accountId === sysAccount.id) {
      planConvertedTotal.set(tx.deferredPlanId, convertAmt(tx.amount));
    }
  }

  // First pass: convert non-final installments and accumulate their sums per plan
  const convertedMap = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.accountId !== sysAccount.id || tx.isDeferredInitial || !tx.deferredPlanId) continue;
    const isFinal =
      typeof tx.installmentIndex === 'number' &&
      typeof tx.installmentTotal === 'number' &&
      tx.installmentIndex === tx.installmentTotal;
    if (!isFinal) {
      const converted = convertAmt(tx.amount);
      convertedMap.set(tx.id, converted);
      planNonFinalSum.set(
        tx.deferredPlanId,
        round2((planNonFinalSum.get(tx.deferredPlanId) ?? 0) + converted)
      );
    }
  }

  const nextTransactions = transactions.map((tx) => {
    if (tx.type === 'transfer' && tx.toAccountId === sysAccount.id) {
      const nextToAmount = convertAmt(tx.toAmount ?? tx.amount);
      return { ...tx, toAmount: nextToAmount };
    }

    if (tx.accountId === sysAccount.id) {
      if (tx.isDeferredInitial) {
        return { ...tx, amount: convertAmt(tx.amount) };
      }

      const isFinal =
        typeof tx.installmentIndex === 'number' &&
        typeof tx.installmentTotal === 'number' &&
        tx.installmentIndex === tx.installmentTotal;

      let nextAmount: number;
      if (isFinal && tx.deferredPlanId && planConvertedTotal.has(tx.deferredPlanId)) {
        const total = planConvertedTotal.get(tx.deferredPlanId) ?? 0;
        const priorSum = planNonFinalSum.get(tx.deferredPlanId) ?? 0;
        nextAmount = Math.max(0, round2(total - priorSum));
      } else {
        nextAmount = convertedMap.get(tx.id) ?? convertAmt(tx.amount);
      }

      return {
        ...tx,
        amount: nextAmount,
        globalAmountSnapshot: nextAmount,
        snapshotCurrency: targetCurrency,
      };
    }

    return tx;
  });

  return { accounts: nextAccounts, transactions: nextTransactions, changed: true };
}


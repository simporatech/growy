import { Account, BudgetCategory, BudgetPeriodType, Transaction } from '../types/finance';
import {
  isDateInTimePeriod,
  resolveTimePeriodBounds,
  TimePeriodValue,
} from './dateRangeFilter';
import { formatDateYYYYMMDD } from './localeDetection';
import { getTransactionGlobalAmount, parseLocalDate } from './transactionMetrics';

export type ExpenseBudgetStatus = 'on_track' | 'near_limit' | 'exceeded';
export type IncomeGoalStatus = 'in_progress' | 'achieved' | 'surpassed';

export interface CategoryProgressMetrics {
  target: number;
  baseTarget: number;
  periodType: BudgetPeriodType;
  isProrated: boolean;
  actual: number;
  remaining: number;
  progressPct: number;
  status: ExpenseBudgetStatus | IncomeGoalStatus;
}

export interface GlobalBudgetSummary {
  totalExpenseBudgeted: number;
  totalExpenseSpent: number;
  globalExpensePct: number;
  expenseHealthStatus: ExpenseBudgetStatus;
  totalIncomeGoal: number;
  totalIncomeEarned: number;
  globalIncomePct: number;
  incomeProgressStatus: IncomeGoalStatus;
}

export function isTransactionInCurrentMonth(
  dateStr: string,
  referenceDate = new Date(),
  timeZone?: string
): boolean {
  const refMonth = formatDateYYYYMMDD(referenceDate, timeZone).slice(0, 7);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (match) {
    return `${match[1]}-${match[2]}` === refMonth;
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return false;
  return formatDateYYYYMMDD(parsed, timeZone).slice(0, 7) === refMonth;
}

function matchesCategory(tx: Transaction, category: BudgetCategory): boolean {
  if (tx.categoryId && tx.categoryId === category.id) return true;
  if (tx.category && tx.category.trim().toLowerCase() === category.name.trim().toLowerCase()) {
    return true;
  }
  return false;
}

function daysBetweenInclusive(startStr: string, endStr: string): number {
  const s = parseLocalDate(startStr);
  const e = parseLocalDate(endStr);
  const ms = e.getTime() - s.getTime();
  if (!Number.isFinite(ms)) return 1;
  return Math.max(1, Math.round(ms / 86400000) + 1);
}

function overlapDaysInclusive(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): number {
  const start = aStart > bStart ? aStart : bStart;
  const end = aEnd < bEnd ? aEnd : bEnd;
  if (start > end) return 0;
  return daysBetweenInclusive(start, end);
}

export function getProratedBudgetTarget(
  category: BudgetCategory,
  baseTarget: number,
  periodFilter?: TimePeriodValue,
  referenceDate = new Date(),
  timeZone?: string
): { target: number; isProrated: boolean; periodType: BudgetPeriodType } {
  const periodType: BudgetPeriodType = category.periodType ?? 'monthly';
  if (!periodFilter || periodFilter.preset === 'all_time') {
    return { target: baseTarget, isProrated: false, periodType };
  }

  const { startDate: filterStart, endDate: filterEnd } = resolveTimePeriodBounds(
    periodFilter,
    timeZone
  );
  if (!filterStart || !filterEnd) {
    return { target: baseTarget, isProrated: false, periodType };
  }

  // Exact unit matches (zero rounding distortion)
  if (
    (periodType === 'daily' && periodFilter.preset === 'today') ||
    (periodType === 'weekly' &&
      (periodFilter.preset === 'this_week' || periodFilter.preset === 'last_7_days')) ||
    (periodType === 'biweekly' && periodFilter.preset === 'biweekly') ||
    (periodType === 'monthly' &&
      (periodFilter.preset === 'this_month' || periodFilter.preset === 'last_month')) ||
    (periodType === 'annual' &&
      (periodFilter.preset === 'this_year' || periodFilter.preset === 'last_year')) ||
    (periodType === 'custom' &&
      periodFilter.preset === 'custom' &&
      category.startDate === filterStart &&
      category.endDate === filterEnd)
  ) {
    return { target: baseTarget, isProrated: false, periodType };
  }

  if (periodType === 'custom' && category.startDate && category.endDate) {
    const totalBudgetDays = daysBetweenInclusive(category.startDate, category.endDate);
    const overlap = overlapDaysInclusive(
      category.startDate,
      category.endDate,
      filterStart,
      filterEnd
    );
    const prorated = Math.round(baseTarget * (overlap / Math.max(1, totalBudgetDays)) * 100) / 100;
    return { target: prorated, isProrated: true, periodType };
  }

  const filterDays = daysBetweenInclusive(filterStart, filterEnd);
  const refDate = parseLocalDate(filterStart);
  const year = refDate.getFullYear();
  const month = refDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInYear = isLeapYear ? 366 : 365;

  let dailyRate = baseTarget / daysInMonth;
  if (periodType === 'daily') dailyRate = baseTarget;
  else if (periodType === 'weekly') dailyRate = baseTarget / 7;
  else if (periodType === 'biweekly') dailyRate = baseTarget / 15;
  else if (periodType === 'annual') dailyRate = baseTarget / daysInYear;
  else if (periodType === 'monthly') dailyRate = baseTarget / daysInMonth;
  else void referenceDate;

  const prorated = Math.round(dailyRate * filterDays * 100) / 100;
  return { target: prorated, isProrated: true, periodType };
}

export function calculateCategoryMetrics(
  category: BudgetCategory,
  transactions: Transaction[],
  accounts: Account[],
  convertToGlobal: (amount: number, fromCurrency: string) => number,
  referenceDate = new Date(),
  globalCurrency?: string,
  periodFilter?: TimePeriodValue,
  timeZone?: string
): CategoryProgressMetrics {
  const accountCurrencyMap = new Map(accounts.map((acc) => [acc.id, acc.currency]));
  const baseTarget = convertToGlobal(category.targetAmount, category.currency || 'USD');
  const { target, isProrated, periodType } = getProratedBudgetTarget(
    category,
    baseTarget,
    periodFilter,
    referenceDate,
    timeZone
  );

  let actual = 0;
  for (const tx of transactions) {
    if (tx.status === 'scheduled') continue;
    if (tx.excludeFromCashFlow) continue;
    if (tx.type !== category.kind) continue;
    if (!matchesCategory(tx, category)) continue;
    if (periodFilter) {
      if (!isDateInTimePeriod(tx.date, periodFilter, timeZone)) continue;
    } else if (!isTransactionInCurrentMonth(tx.date, referenceDate, timeZone)) {
      continue;
    }

    const txCurrency = accountCurrencyMap.get(tx.accountId) ?? category.currency ?? 'USD';
    actual += getTransactionGlobalAmount(tx, txCurrency, convertToGlobal, globalCurrency);
  }

  const progressPct = target > 0 ? (actual / target) * 100 : 0;

  if (category.kind === 'expense') {
    const remaining = target - actual;
    const status: ExpenseBudgetStatus =
      progressPct > 100 ? 'exceeded' : progressPct >= 80 ? 'near_limit' : 'on_track';
    return { target, baseTarget, periodType, isProrated, actual, remaining, progressPct, status };
  }

  const remaining = Math.max(0, target - actual);
  const status: IncomeGoalStatus =
    progressPct > 100 ? 'surpassed' : progressPct >= 100 ? 'achieved' : 'in_progress';
  return { target, baseTarget, periodType, isProrated, actual, remaining, progressPct, status };
}

export function calculateGlobalBudgetSummary(
  categories: BudgetCategory[],
  transactions: Transaction[],
  accounts: Account[],
  convertToGlobal: (amount: number, fromCurrency: string) => number,
  referenceDate = new Date(),
  globalCurrency?: string,
  periodFilter?: TimePeriodValue,
  timeZone?: string
): GlobalBudgetSummary {
  let totalExpenseBudgeted = 0;
  let totalExpenseSpent = 0;
  let totalIncomeGoal = 0;
  let totalIncomeEarned = 0;

  for (const cat of categories) {
    const metrics = calculateCategoryMetrics(
      cat,
      transactions,
      accounts,
      convertToGlobal,
      referenceDate,
      globalCurrency,
      periodFilter,
      timeZone
    );
    if (cat.kind === 'expense') {
      totalExpenseBudgeted += metrics.target;
      totalExpenseSpent += metrics.actual;
    } else {
      totalIncomeGoal += metrics.target;
      totalIncomeEarned += metrics.actual;
    }
  }

  const globalExpensePct =
    totalExpenseBudgeted > 0 ? (totalExpenseSpent / totalExpenseBudgeted) * 100 : 0;
  const expenseHealthStatus: ExpenseBudgetStatus =
    globalExpensePct > 100 ? 'exceeded' : globalExpensePct >= 80 ? 'near_limit' : 'on_track';

  const globalIncomePct = totalIncomeGoal > 0 ? (totalIncomeEarned / totalIncomeGoal) * 100 : 0;
  const incomeProgressStatus: IncomeGoalStatus =
    globalIncomePct > 100 ? 'surpassed' : globalIncomePct >= 100 ? 'achieved' : 'in_progress';

  return {
    totalExpenseBudgeted,
    totalExpenseSpent,
    globalExpensePct,
    expenseHealthStatus,
    totalIncomeGoal,
    totalIncomeEarned,
    globalIncomePct,
    incomeProgressStatus,
  };
}


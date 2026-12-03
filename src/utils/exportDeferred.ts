import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { Account, BudgetCategory, DeferredPlan, Transaction } from '../types/finance';
import { formatCurrencyAmount } from './accountMetrics';
import { getDeferredPlanProgress, getDeferredSystemBreakdown } from './deferredMetrics';
import { formatDateYYYYMMDD } from './localeDetection';

export interface ExportDeferredLabels {
  reportTitle: string;
  accountHolder: string;
  generatedDate: string;
  globalCurrency: string;
  appliedFilters: string;
  colName: string;
  colType: string;
  colAccount: string;
  colCategory: string;
  colTotal: string;
  colApplied: string;
  colRemaining: string;
  colProgress: string;
  colStatus: string;
  colNextDate: string;
  typeExpense: string;
  typeIncome: string;
  statusActive: string;
  statusScheduled: string;
  statusCompleted: string;
  prepaidRemaining: string;
  unearnedPending: string;
  poweredBy: string;
  unknownAccount: string;
  uncategorized: string;
}

export interface ExportDeferredContext {
  accounts: Account[];
  categories: BudgetCategory[];
  transactions: Transaction[];
  accountHolder: string;
  globalCurrency: string;
  systemCurrency: string;
  accentColor: string;
  appliedFiltersText: string;
  timezone?: string;
  convertBetween: (amount: number, fromCurrency: string, toCurrency?: string) => number;
  labels: ExportDeferredLabels;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [151, 242, 204];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return [151, 242, 204];
  return [r, g, b];
}

function resolvePlanStatusLabel(
  progress: ReturnType<typeof getDeferredPlanProgress>,
  labels: ExportDeferredLabels
): string {
  if (progress.isCompleted) return labels.statusCompleted;
  if (progress.appliedCount === 0 && progress.scheduledCount > 0) return labels.statusScheduled;
  return labels.statusActive;
}

export function exportDeferredToExcel(
  plans: DeferredPlan[],
  ctx: ExportDeferredContext
): void {
  const dateStamp = formatDateYYYYMMDD(new Date(), ctx.timezone);
  const { labels } = ctx;
  const accountMap = new Map(ctx.accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(ctx.categories.map((c) => [c.id, c]));
  const convertToGlobal = (amount: number, from: string) =>
    ctx.convertBetween(amount, from, ctx.globalCurrency);
  const breakdown = getDeferredSystemBreakdown(
    plans,
    ctx.transactions,
    convertToGlobal,
    ctx.systemCurrency
  );

  const rows = plans.map((plan) => {
    const acc = accountMap.get(plan.accountId);
    const cat = plan.categoryId ? categoryMap.get(plan.categoryId) : undefined;
    const progress = getDeferredPlanProgress(plan, ctx.transactions);

    return {
      [labels.colName]: plan.name,
      [labels.colType]: plan.kind === 'expense' ? labels.typeExpense : labels.typeIncome,
      [labels.colAccount]: acc ? `${acc.name} (${acc.currency})` : labels.unknownAccount,
      [labels.colCategory]: cat?.name ?? labels.uncategorized,
      [labels.colTotal]: formatCurrencyAmount(plan.totalAmount, plan.currency),
      [labels.colApplied]: formatCurrencyAmount(progress.appliedAmount, ctx.systemCurrency),
      [labels.colRemaining]: formatCurrencyAmount(progress.remainingAmount, ctx.systemCurrency),
      [labels.colProgress]: `${progress.appliedCount}/${progress.totalCount} (${Math.round(
        progress.progressPct
      )}%)`,
      [labels.colStatus]: resolvePlanStatusLabel(progress, labels),
      [labels.colNextDate]: progress.nextScheduledDate ?? '—',
    };
  });

  const summaryRows = [
    { [labels.colName]: labels.reportTitle, [labels.colType]: '' },
    { [labels.colName]: labels.accountHolder, [labels.colType]: ctx.accountHolder },
    { [labels.colName]: labels.generatedDate, [labels.colType]: dateStamp },
    { [labels.colName]: labels.globalCurrency, [labels.colType]: ctx.globalCurrency },
    { [labels.colName]: labels.appliedFilters, [labels.colType]: ctx.appliedFiltersText },
    {
      [labels.colName]: labels.prepaidRemaining,
      [labels.colType]: formatCurrencyAmount(breakdown.prepaidExpensesRemaining, ctx.globalCurrency),
    },
    {
      [labels.colName]: labels.unearnedPending,
      [labels.colType]: formatCurrencyAmount(breakdown.unearnedIncomePending, ctx.globalCurrency),
    },
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.json_to_sheet(rows);
  const wsMeta = XLSX.utils.json_to_sheet(summaryRows, { skipHeader: true });
  XLSX.utils.book_append_sheet(wb, wsData, 'Deferred Plans');
  XLSX.utils.book_append_sheet(wb, wsMeta, 'Summary');
  XLSX.writeFile(wb, `Growy_Deferred_${dateStamp}.xlsx`);
}

export function exportDeferredToPDF(
  plans: DeferredPlan[],
  ctx: ExportDeferredContext
): void {
  const dateStamp = formatDateYYYYMMDD(new Date(), ctx.timezone);
  const { labels } = ctx;
  const accountMap = new Map(ctx.accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(ctx.categories.map((c) => [c.id, c]));
  const convertToGlobal = (amount: number, from: string) =>
    ctx.convertBetween(amount, from, ctx.globalCurrency);
  const breakdown = getDeferredSystemBreakdown(
    plans,
    ctx.transactions,
    convertToGlobal,
    ctx.systemCurrency
  );

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const accentRgb = hexToRgb(ctx.accentColor);

  doc.setFillColor(26, 26, 28);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight(), 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(`Growy — ${labels.reportTitle}`, 40, 44);

  doc.setFontSize(10);
  doc.setTextColor(184, 184, 190);
  doc.text(
    `${labels.accountHolder}: ${ctx.accountHolder}  |  ${labels.generatedDate}: ${dateStamp}  |  ${labels.globalCurrency}: ${ctx.globalCurrency}`,
    40,
    64
  );
  doc.text(`${labels.appliedFilters}: ${ctx.appliedFiltersText}`, 40, 80);
  doc.text(
    `${labels.prepaidRemaining}: +${formatCurrencyAmount(
      breakdown.prepaidExpensesRemaining,
      ctx.globalCurrency
    )}  |  ${labels.unearnedPending}: -${formatCurrencyAmount(
      breakdown.unearnedIncomePending,
      ctx.globalCurrency
    )}`,
    40,
    96
  );

  const body = plans.map((plan) => {
    const acc = accountMap.get(plan.accountId);
    const cat = plan.categoryId ? categoryMap.get(plan.categoryId) : undefined;
    const progress = getDeferredPlanProgress(plan, ctx.transactions);

    return [
      plan.name,
      plan.kind === 'expense' ? labels.typeExpense : labels.typeIncome,
      acc ? `${acc.name} (${acc.currency})` : labels.unknownAccount,
      cat?.name ?? labels.uncategorized,
      formatCurrencyAmount(plan.totalAmount, plan.currency),
      formatCurrencyAmount(progress.appliedAmount, ctx.systemCurrency),
      formatCurrencyAmount(progress.remainingAmount, ctx.systemCurrency),
      `${progress.appliedCount}/${progress.totalCount}`,
      resolvePlanStatusLabel(progress, labels),
      progress.nextScheduledDate ?? '—',
    ];
  });

  autoTable(doc, {
    startY: 112,
    head: [
      [
        labels.colName,
        labels.colType,
        labels.colAccount,
        labels.colCategory,
        labels.colTotal,
        labels.colApplied,
        labels.colRemaining,
        labels.colProgress,
        labels.colStatus,
        labels.colNextDate,
      ],
    ],
    body,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      textColor: [240, 240, 244],
      fillColor: [38, 38, 41],
      lineColor: [64, 64, 70],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: accentRgb,
      textColor: [26, 26, 28],
      fontStyle: 'bold',
    },
  });

  doc.save(`Growy_Deferred_${dateStamp}.pdf`);
}

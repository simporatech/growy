import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Lock,
  X,
} from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  Account,
  BudgetCategory,
  DeferredFrequency,
  DeferredPlan,
  Transaction,
} from '../../types/finance';
import { formatCurrencyAmount } from '../../utils/accountMetrics';
import {
  computeInstallmentDates,
  convertExpenseToDeferredBundle,
  DEFERRED_SYSTEM_ACCOUNT_ID,
  splitAmountIntoInstallments,
} from '../../utils/deferredMetrics';
import { getTodayLocalDateString } from '../../utils/transactionMetrics';
import { CategoryIconBadge } from '../budgets/CategoryIconBadge';
import { GlassDatePicker } from '../common/GlassDatePicker';

interface ConvertToDeferredModalProps {
  transaction: Transaction | null;
  sourceAccount?: Account;
  systemAccount?: Account | null;
  category?: BudgetCategory;
  globalCurrency: string;
  convertBetween: (amount: number, from: string, to: string) => number;
  timeZone?: string;
  onClose: () => void;
  onConfirm: (
    originalTxId: string,
    plan: DeferredPlan,
    generatedTransactions: Transaction[]
  ) => void;
}

const FREQUENCIES: DeferredFrequency[] = [
  'monthly',
  'biweekly',
  'weekly',
  'quarterly',
  'custom',
];

export function ConvertToDeferredModal({
  transaction,
  sourceAccount,
  systemAccount,
  category,
  globalCurrency,
  convertBetween,
  timeZone,
  onClose,
  onConfirm,
}: ConvertToDeferredModalProps) {
  const { t } = useLanguage();
  const isOpen = Boolean(transaction);

  const [planName, setPlanName] = useState('');
  const [installmentCount, setInstallmentCount] = useState('6');
  const [frequency, setFrequency] = useState<DeferredFrequency>('monthly');
  const [customDays, setCustomDays] = useState('30');
  const [startDate, setStartDate] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!transaction) return;
    const defaultTitle =
      transaction.description?.trim() ||
      category?.name ||
      t(
        transaction.type === 'income'
          ? 'transactions.type.income'
          : 'transactions.type.expense'
      );
    setPlanName(defaultTitle);
    setInstallmentCount('6');
    setFrequency('monthly');
    setCustomDays('30');
    setStartDate(transaction.date);
    setConfirmStep(false);
    setError(null);
  }, [transaction, category?.name, t]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const parsedCount = Math.max(2, Math.min(120, Math.floor(Number(installmentCount) || 2)));
  const parsedCustomDays = Math.max(1, Math.floor(Number(customDays) || 30));
  const accountCurrency = sourceAccount?.currency ?? globalCurrency;
  const systemCurrency = systemAccount?.currency ?? globalCurrency;

  const preview = useMemo(() => {
    if (!transaction) return null;
    const totalInSystem =
      accountCurrency === systemCurrency
        ? transaction.amount
        : Number(
            convertBetween(transaction.amount, accountCurrency, systemCurrency).toFixed(2)
          );
    const amounts = splitAmountIntoInstallments(totalInSystem, parsedCount);
    const dates = computeInstallmentDates(
      startDate || transaction.date,
      parsedCount,
      frequency,
      parsedCustomDays
    );
    const todayStr = getTodayLocalDateString(timeZone);
    const appliedCount = dates.filter((d) => d <= todayStr).length;
    const scheduledCount = dates.length - appliedCount;
    const firstAmt = amounts[0] ?? 0;
    const lastAmt = amounts[amounts.length - 1] ?? 0;
    return {
      totalInSystem,
      firstAmt,
      lastAmt,
      hasRemainder: Math.abs(firstAmt - lastAmt) > 0.001,
      firstDate: dates[0] ?? transaction.date,
      lastDate: dates[dates.length - 1] ?? transaction.date,
      appliedCount,
      scheduledCount,
    };
  }, [
    transaction,
    accountCurrency,
    systemCurrency,
    convertBetween,
    parsedCount,
    startDate,
    frequency,
    parsedCustomDays,
    timeZone,
  ]);

  const handleContinueToConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const rawCount = Math.floor(Number(installmentCount));
    if (!Number.isFinite(rawCount) || rawCount < 2 || rawCount > 120) {
      setError(t('deferred.errorInstallments'));
      return;
    }
    if (frequency === 'custom') {
      const rawDays = Math.floor(Number(customDays));
      if (!Number.isFinite(rawDays) || rawDays < 1) {
        setError(t('deferred.errorCustomDays'));
        return;
      }
    }
    if (!startDate) {
      setError(t('deferred.errorStartDate'));
      return;
    }
    setConfirmStep(true);
  };

  const handleExecuteConversion = () => {
    if (!transaction) return;
    const { plan, transactions: generatedTxs } = convertExpenseToDeferredBundle({
      originalTx: transaction,
      planId: crypto.randomUUID(),
      planName:
        planName.trim() ||
        category?.name ||
        t(
          transaction.type === 'income'
            ? 'transactions.type.income'
            : 'transactions.type.expense'
        ),
      accountCurrency,
      systemAccountId: systemAccount?.id ?? DEFERRED_SYSTEM_ACCOUNT_ID,
      systemCurrency,
      installmentCount: parsedCount,
      frequency,
      customDays: frequency === 'custom' ? parsedCustomDays : undefined,
      installmentStartDate: startDate || transaction.date,
      iconId: category?.iconId ?? 'layers',
      color: category?.color ?? '#97f2cc',
      globalCurrency,
      convertBetween,
      timeZone,
    });
    onConfirm(transaction.id, plan, generatedTxs);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && transaction && preview && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="convert-deferred-title"
            initial={{ opacity: 0, scale: 0.96, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 24 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-6 pt-3 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-7 space-y-5"
          >
            <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />

            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="bg-dynamic-accent-soft border-dynamic-accent/40 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border">
                  <CalendarClock className="h-5 w-5 text-dynamic-accent" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="convert-deferred-title"
                    className="font-display text-lg font-semibold text-white truncate"
                  >
                    {confirmStep
                      ? t('deferred.convertConfirmTitle')
                      : t('deferred.convertTitle')}
                  </h2>
                  <p className="text-xs text-[#B8B8BE]">
                    {confirmStep
                      ? t('deferred.convertConfirmSubtitle')
                      : t('deferred.convertSubtitle')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#B8B8BE] hover:bg-white/[0.08] hover:text-white transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Locked Original Expense Summary */}
            <div className="rounded-2xl border border-white/[0.08] bg-black/30 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CategoryIconBadge
                    iconId={
                      category?.iconId ??
                      (transaction.type === 'income' ? 'briefcase' : 'utensils')
                    }
                    color={
                      category?.color ??
                      (transaction.type === 'income' ? '#97f2cc' : '#A78BFA')
                    }
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {category?.name ??
                        transaction.description ??
                        t(
                          transaction.type === 'income'
                            ? 'transactions.type.income'
                            : 'transactions.type.expense'
                        )}
                    </p>
                    <p className="text-xs text-[#B8B8BE] truncate">
                      {sourceAccount?.name ?? t('transactions.unknownAccount')} ·{' '}
                      {transaction.date}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`font-display text-base font-bold tabular-nums ${
                      transaction.type === 'income' ? 'text-dynamic-accent' : 'text-coral'
                    }`}
                  >
                    {transaction.type === 'income' ? '+' : '-'}
                    {formatCurrencyAmount(transaction.amount, accountCurrency)}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#B8B8BE]">
                    <Lock className="h-3 w-3 text-dynamic-accent" />
                    {t('deferred.lockedAmount')}
                  </span>
                </div>
              </div>
            </div>

            {!confirmStep ? (
              <form onSubmit={handleContinueToConfirm} className="space-y-4">
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-coral/35 bg-coral/10 px-3.5 py-2.5 text-xs text-coral"
                  >
                    {error}
                  </div>
                )}

                {/* Plan Name */}
                <div>
                  <label
                    htmlFor="convert-plan-name"
                    className="block text-xs font-medium text-[#B8B8BE] mb-1.5"
                  >
                    {t('deferred.planTitleLabel')}
                  </label>
                  <input
                    id="convert-plan-name"
                    type="text"
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    placeholder={t('transactions.type.expense')}
                    className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-white/25 outline-none transition-all"
                  />
                </div>

                {/* Installments + Frequency */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="convert-installments"
                      className="block text-xs font-medium text-[#B8B8BE] mb-1.5"
                    >
                      {t('deferred.installmentsLabel')}
                    </label>
                    <input
                      id="convert-installments"
                      type="number"
                      min={2}
                      max={120}
                      step={1}
                      value={installmentCount}
                      onChange={(e) => setInstallmentCount(e.target.value)}
                      className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] px-3.5 py-2.5 text-base sm:text-sm text-white tabular-nums outline-none transition-all"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="convert-frequency"
                      className="block text-xs font-medium text-[#B8B8BE] mb-1.5"
                    >
                      {t('deferred.frequencyLabel')}
                    </label>
                    <select
                      id="convert-frequency"
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value as DeferredFrequency)}
                      className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] px-3.5 py-2.5 text-base sm:text-sm text-white outline-none transition-all"
                    >
                      {FREQUENCIES.map((freq) => (
                        <option key={freq} value={freq} className="bg-[#222225] text-white">
                          {t(`deferred.freq.${freq}` as const)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {frequency === 'custom' && (
                  <div>
                    <label
                      htmlFor="convert-custom-days"
                      className="block text-xs font-medium text-[#B8B8BE] mb-1.5"
                    >
                      {t('deferred.customDaysLabel')}
                    </label>
                    <input
                      id="convert-custom-days"
                      type="number"
                      min={1}
                      max={365}
                      step={1}
                      value={customDays}
                      onChange={(e) => setCustomDays(e.target.value)}
                      className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] px-3.5 py-2.5 text-base sm:text-sm text-white tabular-nums outline-none transition-all"
                    />
                  </div>
                )}

                {/* Start Date for 1st Installment */}
                <GlassDatePicker
                  label={t('deferred.firstInstallmentDateLabel')}
                  value={startDate}
                  onChange={setStartDate}
                />

                {/* Live Installment Preview */}
                <div className="rounded-2xl border border-dynamic-accent/30 bg-dynamic-accent-subtle p-4 space-y-1.5 text-xs">
                  <p className="font-semibold text-dynamic-accent">
                    {t('deferred.previewHeader')}
                  </p>
                  <p className="text-white/90 leading-relaxed tabular-nums">
                    {preview.hasRemainder
                      ? t('deferred.previewSplitRemainder')
                          .replace('{count}', String(parsedCount))
                          .replace(
                            '{base}',
                            formatCurrencyAmount(preview.firstAmt, systemCurrency)
                          )
                          .replace(
                            '{last}',
                            formatCurrencyAmount(preview.lastAmt, systemCurrency)
                          )
                      : t('deferred.previewSplitEven')
                          .replace('{count}', String(parsedCount))
                          .replace(
                            '{amount}',
                            formatCurrencyAmount(preview.firstAmt, systemCurrency)
                          )}
                  </p>
                  <p className="text-[#B8B8BE] tabular-nums">
                    {t('deferred.previewScheduleSummary')
                      .replace('{start}', preview.firstDate)
                      .replace('{end}', preview.lastDate)
                      .replace('{applied}', String(preview.appliedCount))
                      .replace('{scheduled}', String(preview.scheduledCount))}
                  </p>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-sm font-medium text-white hover:bg-white/[0.08] active:scale-[0.98] transition-all"
                  >
                    {t('settings.cancel')}
                  </button>
                  <button
                    type="submit"
                    style={{
                      backgroundColor: 'var(--accent-color)',
                      color: 'var(--accent-foreground, #1A1A1C)',
                    }}
                    className="bg-dynamic-accent min-h-[44px] rounded-xl px-5 py-2 text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all"
                  >
                    {t('deferred.continueToConfirm')}
                  </button>
                </div>
              </form>
            ) : (
              /* Irreversible Action Confirmation Step */
              <div className="space-y-4">
                <div className="rounded-2xl border border-amber-400/35 bg-amber-400/10 p-4 flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
                  <div className="space-y-1.5 text-xs leading-relaxed">
                    <p className="font-semibold text-amber-200">
                      {t('deferred.irreversibleBadge')}
                    </p>
                    <p className="text-white/90">
                      {t('deferred.irreversibleWarning')}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-black/25 px-4 py-3 text-xs text-[#B8B8BE] space-y-1 tabular-nums">
                  <p className="font-semibold text-white">{planName.trim()}</p>
                  <p>
                    {parsedCount} × {formatCurrencyAmount(preview.firstAmt, systemCurrency)} (
                    {t(`deferred.freq.${frequency}` as const)}) · {preview.firstDate} →{' '}
                    {preview.lastDate}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmStep(false)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-sm font-medium text-white hover:bg-white/[0.08] active:scale-[0.98] transition-all"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>{t('deferred.backToConfig')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteConversion}
                    style={{
                      backgroundColor: 'var(--accent-color)',
                      color: 'var(--accent-foreground, #1A1A1C)',
                    }}
                    className="bg-dynamic-accent min-h-[44px] rounded-xl px-5 py-2 text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all"
                  >
                    {t('deferred.confirmDeferButton')}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

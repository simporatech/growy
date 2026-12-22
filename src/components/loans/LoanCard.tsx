import { motion } from 'framer-motion';
import { CheckCircle2, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { getLoanSemanticColor } from '../../config/colors';
import { useLanguage } from '../../i18n/LanguageContext';
import { BudgetCategory, Loan } from '../../types/finance';
import { formatCurrencyAmount } from '../../utils/accountMetrics';
import {
  getDaysUntilLoanDue,
  getLoanProgressPct,
  getLoanRemaining,
  isLoanOverdue,
  isLoanSettled,
} from '../../utils/loanMetrics';
import { parseLocalDate } from '../../utils/transactionMetrics';
import { CategoryIconBadge } from '../budgets/CategoryIconBadge';

interface LoanCardProps {
  loan: Loan;
  category?: BudgetCategory;
  globalCurrency: string;
  timezone?: string;
  isHighlighted?: boolean;
  convertToGlobal: (amount: number, fromCurrency: string) => number;
  onRecordPayment: (loan: Loan) => void;
  onEdit: (loan: Loan) => void;
  onDelete: (loan: Loan) => void;
  isOverQuotaLocked?: boolean;
  onLockedAction?: () => void;
}

export function LoanCard({
  loan,
  category,
  globalCurrency,
  timezone,
  isHighlighted = false,
  convertToGlobal,
  onRecordPayment,
  onEdit,
  onDelete,
  isOverQuotaLocked = false,
  onLockedAction,
}: LoanCardProps) {
  const { locale, t } = useLanguage();
  const remaining = getLoanRemaining(loan);
  const progressPct = getLoanProgressPct(loan);
  const settled = isLoanSettled(loan);
  const overdue = isLoanOverdue(loan, timezone);
  const daysLeft = getDaysUntilLoanDue(loan.dueDate, timezone);

  const showConverted = loan.currency !== globalCurrency;
  const convertedRemaining = convertToGlobal(remaining, loan.currency);

  const dueDateObj = parseLocalDate(loan.dueDate);
  const dueMonth = new Intl.DateTimeFormat(locale === 'es' ? 'es-ES' : 'en-US', {
    month: 'short',
  })
    .format(dueDateObj)
    .replace('.', '')
    .toUpperCase();
  const dueDay = dueDateObj.getDate();

  let urgencySubLabel = t('loans.settled');
  let dateBlockClass = 'border-[#97F2CC]/30 bg-[#97F2CC]/10 text-[#97F2CC]';

  if (!settled) {
    if (overdue) {
      urgencySubLabel = `-${Math.abs(daysLeft)}d`;
      dateBlockClass = 'border-[#F2998D]/40 bg-[#F2998D]/15 text-[#F2998D]';
    } else if (daysLeft === 0) {
      urgencySubLabel = t('loans.dueToday');
      dateBlockClass = 'border-amber-400/40 bg-amber-400/12 text-amber-300';
    } else if (daysLeft === 1) {
      urgencySubLabel = '1d';
      dateBlockClass = 'border-amber-400/40 bg-amber-400/12 text-amber-300';
    } else {
      urgencySubLabel = `${daysLeft}d`;
      dateBlockClass =
        daysLeft <= 7
          ? 'border-amber-400/35 bg-amber-400/12 text-amber-300'
          : 'border-white/[0.1] bg-black/35 text-[#E4E4E7]';
    }
  }

  const isPayable = loan.direction === 'payable';
  const displayIconId = category?.iconId ?? loan.iconId;
  const displayColor = getLoanSemanticColor(loan.direction);

  const meterGradient = isPayable
    ? 'linear-gradient(90deg, #F2998D 0%, #F49DA4 100%)'
    : 'linear-gradient(90deg, #97F2CC 0%, #8EE5C8 100%)';

  const formattedRemaining = formatCurrencyAmount(remaining, loan.currency);
  const formattedPrincipal = formatCurrencyAmount(loan.principalAmount, loan.currency);

  return (
    <motion.article
      id={`loan-card-${loan.id}`}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: settled ? 0.76 : 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className={`group relative overflow-hidden rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 transition-colors duration-150 ${
        isPayable
          ? 'border-[#F2998D]/22 hover:border-[#F2998D]/40'
          : 'border-[#97F2CC]/22 hover:border-[#97F2CC]/40'
      } ${
        isHighlighted
          ? 'ring-2 ring-[var(--accent-color)] ring-offset-2 ring-offset-[#1A1A1C]'
          : ''
      }`}
      style={{
        backgroundColor: 'rgba(42, 42, 45, 0.72)',
        backgroundImage: `linear-gradient(100deg, color-mix(in srgb, ${displayColor} 10%, transparent) 0%, color-mix(in srgb, ${displayColor} 3%, transparent) 42%, transparent 78%)`,
      }}
    >
      <div className="flex flex-col lg:flex-row lg:items-center gap-3.5 lg:gap-5">
        {/* Top/Left: Due Date Urgency Block + Icon + Title & Counterparty */}
        <div className="flex items-center justify-between gap-3 min-w-0 lg:flex-1">
          <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
            {/* Compact Due Date / Urgency Chip */}
            <div
              className={`flex h-14 w-[62px] sm:w-[68px] shrink-0 flex-col items-center justify-center rounded-2xl border px-1 text-center tabular-nums ${dateBlockClass}`}
              title={loan.dueDate}
            >
              <span className="text-[10px] font-bold tracking-wider opacity-85 leading-none">
                {dueMonth}
              </span>
              <span className="mt-0.5 font-display text-lg font-bold leading-none">
                {dueDay}
              </span>
              <span className="mt-0.5 text-[10px] font-semibold leading-none opacity-90 truncate max-w-full">
                {urgencySubLabel}
              </span>
            </div>

            <CategoryIconBadge iconId={displayIconId} color={displayColor} size="md" />

            <div className="min-w-0 flex-1">
              <h3 className="font-display text-[15px] sm:text-base font-semibold text-white line-clamp-1 break-words">
                {loan.title}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {loan.counterparty && (
                  <span className="inline-flex items-center rounded-md border border-white/[0.1] bg-white/[0.05] px-2 py-0.5 text-[11px] font-medium text-[#E4E4E7] truncate max-w-[160px]">
                    {loan.counterparty}
                  </span>
                )}
                {category && (
                  <span className="inline-flex items-center rounded-md border border-white/[0.08] bg-black/25 px-2 py-0.5 text-[11px] text-[#B8B8BE] truncate max-w-[140px]">
                    {category.name}
                  </span>
                )}
                {isOverQuotaLocked && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-coral/35 bg-coral/15 px-2 py-0.5 text-[10px] font-semibold text-coral whitespace-nowrap">
                    <Lock className="h-2.5 w-2.5 shrink-0" />
                    <span>{t('billing.readOnlyBadge')}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Remaining Balance Readout */}
          <div className="text-right shrink-0 lg:hidden">
            <p
              className="font-display text-base font-bold tabular-nums whitespace-nowrap"
              style={{ color: settled ? '#97F2CC' : '#FFFFFF' }}
            >
              {formattedRemaining}
            </p>
            <p className="text-[11px] text-[#8E8E93] tabular-nums whitespace-nowrap">
              {t('loans.remainingOf')} {formattedPrincipal}
            </p>
          </div>
        </div>

        {/* Center: Amortization Payoff Meter */}
        <div className="flex flex-col gap-1.5 lg:w-48 xl:w-56 shrink-0">
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span className="font-semibold" style={{ color: displayColor }}>
              {progressPct.toFixed(0)}% {t('loans.paidPct')}
            </span>
            <span className="text-[#8E8E93] hidden lg:inline whitespace-nowrap">
              {t('loans.remainingOf')} {formattedPrincipal}
            </span>
            <span className="text-[#8E8E93] lg:hidden whitespace-nowrap">
              {showConverted
                ? `${t('subs.approx')} ${formatCurrencyAmount(convertedRemaining, globalCurrency)}`
                : ''}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/45 border border-white/[0.06]">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              className="h-full rounded-full"
              style={{ backgroundImage: meterGradient }}
            />
          </div>
        </div>

        {/* Right Action Anchor: Remaining (Desktop) + Always-Visible Pay Button + Edit/Delete */}
        <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0 pt-2.5 border-t border-white/[0.06] lg:pt-0 lg:border-t-0">
          <div className="hidden lg:block text-right min-w-[120px]">
            <p className="font-display text-base font-bold text-white tabular-nums whitespace-nowrap">
              {formattedRemaining}
            </p>
            {showConverted && (
              <p className="text-[11px] text-[#8E8E93] tabular-nums whitespace-nowrap">
                {t('subs.approx')} {formatCurrencyAmount(convertedRemaining, globalCurrency)}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 w-full lg:w-auto justify-between lg:justify-end">
            {settled ? (
              <span className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#97F2CC]/35 bg-[#97F2CC]/12 px-3 text-xs font-semibold text-[#97F2CC] whitespace-nowrap">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{t('loans.settled')}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => (isOverQuotaLocked ? onLockedAction?.() : onRecordPayment(loan))}
                style={
                  isOverQuotaLocked
                    ? undefined
                    : {
                        backgroundColor: displayColor,
                        color: '#111111',
                      }
                }
                className={`inline-flex h-10 lg:h-9 items-center justify-center gap-1 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap transition-opacity duration-150 hover:opacity-90 active:scale-[0.98] ${
                  isOverQuotaLocked
                    ? 'border border-coral/35 bg-coral/15 text-coral hover:bg-coral/20'
                    : ''
                }`}
              >
                {isOverQuotaLocked ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                )}
                <span>{t('loans.payShort')}</span>
              </button>
            )}

            <div className="flex items-center gap-0.5 shrink-0 opacity-80 lg:opacity-60 lg:group-hover:opacity-100 transition-opacity duration-150">
              <button
                type="button"
                onClick={() => (isOverQuotaLocked ? onLockedAction?.() : onEdit(loan))}
                aria-label={t('loans.edit')}
                title={isOverQuotaLocked ? t('billing.readOnlyBadge') : t('loans.edit')}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-150 ${
                  isOverQuotaLocked
                    ? 'text-coral/80 hover:bg-coral/15'
                    : 'text-[#B8B8BE] hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                {isOverQuotaLocked ? <Lock className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => onDelete(loan)}
                aria-label={t('loans.delete')}
                title={t('loans.delete')}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#B8B8BE] hover:bg-coral/15 hover:text-coral transition-colors duration-150"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.article>
  );
}

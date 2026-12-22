import { motion } from 'framer-motion';
import { Lock, Pencil, Trash2 } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { BudgetCategory } from '../../types/finance';
import { formatCurrencyAmount } from '../../utils/accountMetrics';
import { CategoryProgressMetrics } from '../../utils/budgetMetrics';
import { CategoryIconBadge } from './CategoryIconBadge';

interface BudgetCardProps {
  category: BudgetCategory;
  metrics: CategoryProgressMetrics;
  globalCurrency: string;
  onEdit?: () => void;
  onDelete?: () => void;
  preview?: boolean;
  isOverQuotaLocked?: boolean;
  onLockedAction?: () => void;
}

export function BudgetCard({
  category,
  metrics,
  globalCurrency,
  onEdit,
  onDelete,
  preview = false,
  isOverQuotaLocked = false,
  onLockedAction,
}: BudgetCardProps) {
  const { t } = useLanguage();

  const isExpenseExceeded = category.kind === 'expense' && metrics.status === 'exceeded';
  const isExpenseNearLimit = category.kind === 'expense' && metrics.status === 'near_limit';
  const isIncomeDone =
    category.kind === 'income' && (metrics.status === 'achieved' || metrics.status === 'surpassed');

  const clampedWidth = Math.min(100, Math.max(0, metrics.progressPct));

  const barGradient = isExpenseExceeded
    ? 'linear-gradient(90deg, #F2998D 0%, #F49DA4 100%)'
    : isExpenseNearLimit
      ? 'linear-gradient(90deg, #F6C177 0%, #F5DA7F 100%)'
      : `linear-gradient(90deg, ${category.color} 0%, color-mix(in srgb, ${category.color} 72%, #FFFFFF) 100%)`;

  const statusBadgeClass = isExpenseExceeded
    ? 'border-coral/35 bg-coral/12 text-coral'
    : isExpenseNearLimit
      ? 'border-amber-400/35 bg-amber-400/12 text-amber-300'
      : isIncomeDone
        ? 'bg-dynamic-accent-soft text-dynamic-accent border-dynamic-accent border'
        : 'border-white/[0.1] bg-white/[0.05] text-[#B8B8BE]';

  const statusLabel = t(`budgets.status.${metrics.status}` as const);

  const remainingLabel =
    category.kind === 'expense'
      ? metrics.remaining < 0
        ? t('budgets.overBy')
        : t('budgets.remaining')
      : metrics.actual > metrics.target
        ? t('budgets.surplus')
        : t('budgets.toGoal');

  const remainingDisplayValue =
    category.kind === 'expense'
      ? Math.abs(metrics.remaining)
      : metrics.actual > metrics.target
        ? metrics.actual - metrics.target
        : metrics.remaining;

  const formattedActual = formatCurrencyAmount(metrics.actual, globalCurrency);
  const formattedTargetOnly = metrics.target.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const rowContent = (
    <motion.article
      layout={!preview}
      initial={preview ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="group relative px-4 py-3.5 sm:px-5 sm:py-4 transition-colors duration-150 hover:bg-white/[0.03]"
      style={{
        backgroundImage: `linear-gradient(90deg, color-mix(in srgb, ${category.color} 9%, transparent) 0%, color-mix(in srgb, ${category.color} 3%, transparent) 38%, transparent 72%)`,
      }}
    >
      {/* Desktop: clean single-line 3-zone row | Mobile: compact 2-line row */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-5">
        {/* Zone 1 (Left): Icon + Name + Compact Tags */}
        <div className="flex items-start sm:items-center justify-between gap-3 min-w-0 lg:flex-1">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <CategoryIconBadge iconId={category.iconId} color={category.color} size="md" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="font-display text-[15px] sm:text-base font-semibold text-white truncate max-w-full">
                  {category.name || t('categoryModal.namePlaceholder')}
                </h3>
                <span className="inline-flex items-center rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-[#C8C8CE] whitespace-nowrap">
                  {t(`budgets.period.${metrics.periodType}` as const)}
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${statusBadgeClass}`}
                >
                  {statusLabel}
                </span>
                {metrics.isProrated && (
                  <span className="inline-flex items-center rounded-full border border-dynamic-accent/40 bg-dynamic-accent-subtle px-2 py-0.5 text-[10px] font-semibold text-dynamic-accent whitespace-nowrap">
                    {t('budgets.proratedBadge')}
                  </span>
                )}
                {isOverQuotaLocked && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-coral/35 bg-coral/15 px-2 py-0.5 text-[10px] font-semibold text-coral whitespace-nowrap">
                    <Lock className="h-2.5 w-2.5 shrink-0" />
                    <span>{t('billing.readOnlyBadge')}</span>
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[12px] text-[#9A9AA2] tabular-nums lg:hidden">
                <span className={isExpenseExceeded ? 'text-coral font-semibold' : 'text-white font-medium'}>
                  {formattedActual}
                </span>{' '}
                / {formattedTargetOnly}
              </p>
            </div>
          </div>

          {/* Mobile Action Buttons */}
          {!preview && (onEdit || onDelete) && (
            <div className="flex lg:hidden items-center gap-0.5 shrink-0">
              {onEdit && (
                <button
                  type="button"
                  onClick={isOverQuotaLocked ? onLockedAction : onEdit}
                  aria-label={t('budgets.edit')}
                  title={isOverQuotaLocked ? t('billing.readOnlyBadge') : t('budgets.edit')}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-150 ${
                    isOverQuotaLocked
                      ? 'text-coral/80 hover:bg-coral/15'
                      : 'text-[#8E8E93] hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  {isOverQuotaLocked ? <Lock className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={onDelete}
                  aria-label={t('budgets.delete')}
                  title={t('budgets.delete')}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[#8E8E93] hover:bg-coral/15 hover:text-coral transition-colors duration-150"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Zone 2 (Center): Slim Gradient Progress Bar + Mobile % */}
        <div className="flex items-center gap-3 lg:w-44 xl:w-56 shrink-0">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/40 border border-white/[0.06]">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${clampedWidth}%` }}
              transition={{ type: 'spring', stiffness: 280, damping: 30 }}
              className="h-full rounded-full"
              style={{ backgroundImage: barGradient }}
            />
          </div>
          <span
            className={`lg:hidden font-display text-xs font-semibold tabular-nums w-9 text-right shrink-0 ${
              isExpenseExceeded ? 'text-coral' : isIncomeDone ? 'text-dynamic-accent' : 'text-white'
            }`}
          >
            {metrics.progressPct.toFixed(0)}%
          </span>
        </div>

        {/* Zone 3 (Right Desktop): Single Numeric Readout + % + Discreet Actions */}
        <div className="hidden lg:flex items-center gap-4 shrink-0">
          <div className="text-right min-w-[165px] xl:min-w-[185px]">
            <p className="font-display text-sm font-semibold text-white tabular-nums whitespace-nowrap">
              <span className={isExpenseExceeded ? 'text-coral' : 'text-white'}>
                {formattedActual}
              </span>{' '}
              <span className="text-[#8E8E93] font-normal">/ {formattedTargetOnly}</span>
            </p>
            <p
              className={`mt-0.5 text-[11px] tabular-nums whitespace-nowrap ${
                isExpenseExceeded
                  ? 'text-coral/90'
                  : isIncomeDone
                    ? 'text-dynamic-accent/90'
                    : 'text-[#8E8E93]'
              }`}
            >
              {remainingLabel}: {formatCurrencyAmount(remainingDisplayValue, globalCurrency)}
            </p>
          </div>

          <span
            className={`font-display text-sm font-bold tabular-nums w-11 text-right shrink-0 ${
              isExpenseExceeded ? 'text-coral' : isIncomeDone ? 'text-dynamic-accent' : 'text-white'
            }`}
          >
            {metrics.progressPct.toFixed(0)}%
          </span>

          {!preview && (onEdit || onDelete) && (
            <div className="flex items-center gap-0.5 shrink-0 opacity-60 group-hover:opacity-100 transition-opacity duration-150">
              {onEdit && (
                <button
                  type="button"
                  onClick={isOverQuotaLocked ? onLockedAction : onEdit}
                  aria-label={t('budgets.edit')}
                  title={isOverQuotaLocked ? t('billing.readOnlyBadge') : t('budgets.edit')}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-150 ${
                    isOverQuotaLocked
                      ? 'text-coral/80 hover:bg-coral/15'
                      : 'text-[#B8B8BE] hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  {isOverQuotaLocked ? <Lock className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={onDelete}
                  aria-label={t('budgets.delete')}
                  title={t('budgets.delete')}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[#B8B8BE] hover:bg-coral/15 hover:text-coral transition-colors duration-150"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.article>
  );

  if (preview) {
    return <div className="glass-card overflow-hidden">{rowContent}</div>;
  }

  return rowContent;
}

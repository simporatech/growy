import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Crown, Sparkles, X, Zap } from 'lucide-react';
import { BillingCycle, getPaddlePriceId, PLAN_DEFINITIONS } from '../../config/plans';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { isPaddleConfigured, openPaddleCheckout } from '../../utils/paddle';

export function UpgradeModal() {
  const { user } = useAuth();
  const { tier, upgradeModalOpen, upgradeReason, closeUpgradeModal } = useSubscription();
  const { locale, t } = useLanguage();
  const [cycle, setCycle] = useState<BillingCycle>('yearly');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [loadingTier, setLoadingTier] = useState<'plus' | 'pro' | null>(null);

  if (typeof document === 'undefined') return null;

  const handleCheckout = async (targetTier: 'plus' | 'pro') => {
    if (!user) return;
    setCheckoutError(null);
    const priceId = getPaddlePriceId(targetTier, cycle);
    if (!isPaddleConfigured() || !priceId) {
      setCheckoutError(t('billing.checkoutUnavailable'));
      return;
    }
    setLoadingTier(targetTier);
    try {
      const opened = await openPaddleCheckout({
        priceId,
        userId: user.id,
        email: user.email,
        locale,
      });
      if (!opened) {
        setCheckoutError(t('billing.checkoutUnavailable'));
      }
    } catch {
      setCheckoutError(t('billing.checkoutUnavailable'));
    } finally {
      setLoadingTier(null);
    }
  };

  const plusPrice =
    cycle === 'yearly'
      ? `$${PLAN_DEFINITIONS.plus.yearlyPriceUsd}`
      : `$${PLAN_DEFINITIONS.plus.monthlyPriceUsd}`;
  const proPrice =
    cycle === 'yearly'
      ? `$${PLAN_DEFINITIONS.pro.yearlyPriceUsd}`
      : `$${PLAN_DEFINITIONS.pro.monthlyPriceUsd}`;
  const periodSuffix = cycle === 'yearly' ? t('billing.perYear') : t('billing.perMonth');

  return createPortal(
    <AnimatePresence>
      {upgradeModalOpen && (
        <motion.div
          data-portal-popover="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={closeUpgradeModal}
          className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="upgrade-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 24 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-card w-full sm:max-w-5xl max-h-[92dvh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0 shadow-[0_28px_64px_-16px_rgba(0,0,0,0.8)]"
          >
            {/* Sticky Header */}
            <div className="shrink-0 px-5 sm:px-7 pt-3 sm:pt-5 pb-4 border-b border-white/[0.08] space-y-3">
              <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="upgrade-modal-title"
                      className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white"
                    >
                      {t('billing.upgradeTitle')}
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full border border-dynamic-accent bg-dynamic-accent-subtle px-2.5 py-0.5 text-xs font-semibold text-dynamic-accent">
                      <Sparkles className="h-3 w-3" />
                      {t('billing.trialBadge')}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[#B8B8BE]">
                    {upgradeReason || t('billing.upgradeSubtitle')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeUpgradeModal}
                  aria-label="Close"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.04] text-[#B8B8BE] hover:text-white active:scale-95 transition-all"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Billing Cycle Toggle */}
              <div className="flex items-center justify-center sm:justify-start">
                <div className="inline-flex items-center rounded-2xl border border-white/[0.08] bg-black/35 p-1">
                  <button
                    type="button"
                    onClick={() => setCycle('monthly')}
                    className={`min-h-[38px] rounded-xl px-4 text-xs sm:text-sm font-semibold transition-all ${
                      cycle === 'monthly'
                        ? 'bg-white/[0.12] text-white'
                        : 'text-[#B8B8BE] hover:text-white'
                    }`}
                  >
                    {t('billing.monthly')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCycle('yearly')}
                    className={`min-h-[38px] inline-flex items-center gap-2 rounded-xl px-4 text-xs sm:text-sm font-semibold transition-all ${
                      cycle === 'yearly'
                        ? 'bg-dynamic-accent-soft border border-dynamic-accent text-white'
                        : 'text-[#B8B8BE] hover:text-white'
                    }`}
                  >
                    <span>{t('billing.yearly')}</span>
                    <span className="rounded-full bg-dynamic-accent px-2 py-0.5 text-[11px] font-bold text-[#1A1A1C]">
                      {t('billing.save33')}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Scrollable Comparison Cards */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-7 space-y-4">
              {checkoutError && (
                <div className="rounded-2xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
                  {checkoutError}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Free Tier */}
                <div className="rounded-3xl border border-white/[0.08] bg-black/25 p-5 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div>
                      <p className="text-sm font-semibold text-[#B8B8BE]">{t('billing.plan.free')}</p>
                      <div className="mt-2 flex items-baseline gap-1 tabular-nums">
                        <span className="font-display text-3xl font-bold text-white">$0</span>
                        <span className="text-xs text-[#8E8E93]">{t('billing.perMonth')}</span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#B8B8BE]">{t('billing.freeDesc')}</p>
                    </div>

                    <ul className="space-y-2.5 text-sm text-[#E5E5EA]">
                      {[
                        t('billing.feat.freeAccounts'),
                        t('billing.feat.freeTx'),
                        t('billing.feat.freeBudgetsGoals'),
                        t('billing.feat.freeAi'),
                        t('billing.feat.freeDevices'),
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="h-4 w-4 text-[#B8B8BE] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="h-11 flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-sm font-medium text-[#B8B8BE]">
                    {tier === 'free' ? t('billing.currentPlan') : t('billing.included')}
                  </div>
                </div>

                {/* Growy Plus Tier */}
                <div className="rounded-3xl border border-white/[0.14] bg-white/[0.03] p-5 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                          <Zap className="h-4 w-4 text-dynamic-accent" />
                          {t('billing.plan.plus')}
                        </p>
                      </div>
                      <div className="mt-2 flex items-baseline gap-1 tabular-nums">
                        <span className="font-display text-3xl font-bold text-white">
                          {plusPrice}
                        </span>
                        <span className="text-xs text-[#8E8E93]">{periodSuffix}</span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#B8B8BE]">{t('billing.plusDesc')}</p>
                    </div>

                    <ul className="space-y-2.5 text-sm text-[#E5E5EA]">
                      {[
                        t('billing.feat.plusAccounts'),
                        t('billing.feat.plusTx'),
                        t('billing.feat.plusBudgetsGoals'),
                        t('billing.feat.plusAutomation'),
                        t('billing.feat.plusAi'),
                        t('billing.feat.plusDevices'),
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="h-4 w-4 text-dynamic-accent shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={tier === 'plus' || loadingTier !== null}
                    onClick={() => void handleCheckout('plus')}
                    className={`h-11 w-full rounded-xl px-4 text-sm font-semibold transition-all active:scale-[0.98] ${
                      tier === 'plus'
                        ? 'border border-dynamic-accent bg-dynamic-accent-subtle text-dynamic-accent cursor-default'
                        : 'border border-white/[0.15] bg-white/[0.08] text-white hover:bg-white/[0.14]'
                    }`}
                  >
                    {tier === 'plus'
                      ? t('billing.currentPlan')
                      : loadingTier === 'plus'
                        ? t('billing.openingCheckout')
                        : t('billing.upgradeToPlus')}
                  </button>
                </div>

                {/* Growy Pro Tier */}
                <div className="rounded-3xl border border-dynamic-accent bg-dynamic-accent-subtle p-5 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-dynamic-accent">
                          <Crown className="h-4 w-4" />
                          {t('billing.plan.pro')}
                        </p>
                        <span className="rounded-full bg-dynamic-accent px-2.5 py-0.5 text-[11px] font-bold text-[#1A1A1C]">
                          {t('billing.trialBadge')}
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline gap-1 tabular-nums">
                        <span className="font-display text-3xl font-bold text-white">
                          {proPrice}
                        </span>
                        <span className="text-xs text-[#B8B8BE]">{periodSuffix}</span>
                      </div>
                      <p className="mt-1.5 text-xs text-white/80">{t('billing.proDesc')}</p>
                    </div>

                    <ul className="space-y-2.5 text-sm text-white">
                      {[
                        t('billing.feat.proUnlimited'),
                        t('billing.feat.proAutomation'),
                        t('billing.feat.proAi'),
                        t('billing.feat.proDevices'),
                        t('billing.feat.proExports'),
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="h-4 w-4 text-dynamic-accent shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={tier === 'pro' || loadingTier !== null}
                    onClick={() => void handleCheckout('pro')}
                    style={tier === 'pro' ? undefined : { color: 'var(--accent-foreground)' }}
                    className={`h-11 w-full rounded-xl px-4 text-sm font-semibold transition-all active:scale-[0.98] ${
                      tier === 'pro'
                        ? 'border border-dynamic-accent bg-dynamic-accent-soft text-dynamic-accent cursor-default'
                        : 'bg-dynamic-accent hover:opacity-95'
                    }`}
                  >
                    {tier === 'pro'
                      ? t('billing.currentPlan')
                      : loadingTier === 'pro'
                        ? t('billing.openingCheckout')
                        : t('billing.startProTrial')}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}


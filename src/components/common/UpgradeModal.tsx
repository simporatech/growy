import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Check, Crown, Sparkles, X, Zap } from 'lucide-react';
import {
  BillingCycle,
  getPaddlePriceId,
  getPlanLimits,
  PLAN_DEFINITIONS,
  PlanTier,
  TIER_RANK,
} from '../../config/plans';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { isPaddleConfigured, openPaddleCheckout } from '../../utils/paddle';
import { isPricingPath, navigateToPath } from '../../utils/legalRoute';

export function UpgradeModal() {
  const { user } = useAuth();
  const {
    tier,
    usage,
    currentPeriodEnd,
    trialEndsAt,
    cancelAtPeriodEnd,
    hasPaddleCustomer,
    hasPaddleSubscription,
    upgradeModalOpen,
    upgradeReason,
    closeUpgradeModal,
    cancelSubscription,
    resumeSubscription,
    openBillingPortal,
  } = useSubscription();
  const { locale, t } = useLanguage();
  const [cycle, setCycle] = useState<BillingCycle>('yearly');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [loadingTier, setLoadingTier] = useState<'plus' | 'pro' | null>(null);
  const [pendingDowngradeTier, setPendingDowngradeTier] = useState<PlanTier | null>(null);

  if (typeof document === 'undefined') return null;

  const getDowngradeImpact = (targetTier: PlanTier) => {
    const targetLimits = getPlanLimits(targetTier);
    const items = [
      { label: t('nav.accounts'), current: usage.accounts, max: targetLimits.maxAccounts },
      { label: t('budgets.expenseTab'), current: usage.budgets, max: targetLimits.maxBudgets },
      { label: t('budgets.incomeTab'), current: usage.goals, max: targetLimits.maxGoals },
      { label: t('nav.subscriptions'), current: usage.recurring, max: targetLimits.maxRecurring },
      { label: t('nav.loans'), current: usage.loans, max: targetLimits.maxLoans },
    ];
    return items.filter((item) => Number.isFinite(item.max) && item.current > item.max);
  };

  const executeCheckout = async (targetTier: 'plus' | 'pro') => {
    if (!user) return;
    setCheckoutError(null);
    const priceId = getPaddlePriceId(targetTier, cycle);
    if (!isPaddleConfigured() || !priceId) {
      console.error('[Paddle] Checkout unavailable:', {
        configured: isPaddleConfigured(),
        tier: targetTier,
        cycle,
        hasPriceId: Boolean(priceId),
      });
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
    } catch (error) {
      console.error('[Paddle] Failed to open checkout:', error);
      setCheckoutError(t('billing.checkoutUnavailable'));
    } finally {
      setLoadingTier(null);
    }
  };

  const handleDismiss = () => {
    closeUpgradeModal();
    if (typeof window !== 'undefined' && isPricingPath(window.location.pathname)) {
      const target = user ? '/overview' : '/';
      window.history.replaceState({}, '', target);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handlePlanSelect = (targetTier: PlanTier) => {
    if (!user) {
      handleDismiss();
      return;
    }
    if (targetTier === tier) return;
    if (TIER_RANK[targetTier] < TIER_RANK[tier]) {
      setPendingDowngradeTier(targetTier);
      return;
    }
    if (targetTier === 'plus' || targetTier === 'pro') {
      void executeCheckout(targetTier);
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
          onClick={handleDismiss}
          className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md"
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
                  onClick={handleDismiss}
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
              {/* Billing Portal / Resume Bar for Active Paid Subscribers */}
              {tier !== 'free' && (hasPaddleCustomer || cancelAtPeriodEnd) && (
                <div className="rounded-2xl border border-white/[0.08] bg-black/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#D1D1D6]">
                    {cancelAtPeriodEnd
                      ? t('billing.cancelsOnBanner')
                          .replace(
                            '{date}',
                            new Date(
                              currentPeriodEnd || trialEndsAt || Date.now()
                            ).toLocaleDateString(locale === 'es' ? 'es-ES' : 'en-US', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })
                          )
                          .replace('{plan}', t(`billing.plan.${tier}` as const))
                      : t('billing.manageSubtitleModal')}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {hasPaddleCustomer && (
                      <button
                        type="button"
                        onClick={() => void openBillingPortal()}
                        className="h-9 rounded-xl border border-white/[0.12] bg-white/[0.06] px-3 text-xs font-semibold text-white hover:bg-white/[0.12] transition-all"
                      >
                        {t('billing.managePaymentInvoices')}
                      </button>
                    )}
                    {cancelAtPeriodEnd && hasPaddleSubscription && (
                      <button
                        type="button"
                        onClick={() => void resumeSubscription()}
                        style={{ color: 'var(--accent-foreground)' }}
                        className="bg-dynamic-accent h-9 rounded-xl px-3 text-xs font-semibold hover:opacity-90 transition-all"
                      >
                        {t('billing.resumeSubscription')}
                      </button>
                    )}
                  </div>
                </div>
              )}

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

                  {!user ? (
                    <button
                      type="button"
                      onClick={() => handlePlanSelect('free')}
                      className="h-11 w-full rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white hover:bg-white/[0.08] active:scale-[0.98] transition-colors"
                    >
                      {locale === 'es' ? 'Comenzar gratis' : 'Start Free'}
                    </button>
                  ) : tier === 'free' ? (
                    <div className="h-11 flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-sm font-medium text-[#B8B8BE]">
                      {t('billing.currentPlan')}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handlePlanSelect('free')}
                      className="h-11 w-full rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-[#B8B8BE] hover:bg-white/[0.08] hover:text-white active:scale-[0.98] transition-all"
                    >
                      {t('billing.downgradeToFree')}
                    </button>
                  )}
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
                    onClick={() => handlePlanSelect('plus')}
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
                        : tier === 'pro'
                          ? t('billing.switchToPlus')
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
                    onClick={() => handlePlanSelect('pro')}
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

              {/* Downgrade Warning Confirmation Panel */}
              {pendingDowngradeTier && (
                <div className="rounded-3xl border border-amber-400/35 bg-amber-400/10 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/15">
                      <AlertTriangle className="h-5 w-5 text-amber-300" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold text-white">
                        {t('billing.downgradeTitle').replace(
                          '{plan}',
                          t(`billing.plan.${pendingDowngradeTier}` as const)
                        )}
                      </h3>
                      <p className="mt-1 text-sm text-amber-100/90 leading-relaxed">
                        {t('billing.downgradeNoDataLoss')}
                      </p>
                    </div>
                  </div>

                  {getDowngradeImpact(pendingDowngradeTier).length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {getDowngradeImpact(pendingDowngradeTier).map((row) => (
                        <div
                          key={row.label}
                          className="rounded-2xl border border-white/[0.08] bg-black/35 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums"
                        >
                          <span className="font-medium text-white/90">{row.label}</span>
                          <span className="text-amber-200 font-semibold">
                            {t('billing.downgradeRowSummary')
                              .replace('{current}', String(row.current))
                              .replace('{active}', String(row.max))
                              .replace('{locked}', String(row.current - row.max))}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPendingDowngradeTier(null)}
                      className="h-10 rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-semibold text-white hover:bg-white/[0.12] transition-all"
                    >
                      {t('billing.keepCurrentPlan')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const target = pendingDowngradeTier;
                        setPendingDowngradeTier(null);
                        if (target === 'plus') {
                          void executeCheckout('plus');
                        } else if (hasPaddleSubscription) {
                          const res = await cancelSubscription();
                          if (!res.ok && res.error) {
                            setCheckoutError(res.error);
                          }
                        } else {
                          setCheckoutError(t('billing.cancelViaPaddleNotice'));
                        }
                      }}
                      className="h-10 rounded-xl border border-amber-400/40 bg-amber-400/20 px-4 text-xs font-semibold text-amber-200 hover:bg-amber-400/30 transition-all"
                    >
                      {t('billing.confirmDowngrade')}
                    </button>
                  </div>
                </div>
              )}

              {/* Merchant of Record & Legal Links */}
              <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[#A3A3A3]">
                <span>Paddle.com · Merchant of Record</span>
                <a
                  href="/terms"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    closeUpgradeModal();
                    navigateToPath('/terms');
                  }}
                  className="hover:text-white transition-colors underline underline-offset-2"
                >
                  {t('legal.terms')}
                </a>
                <a
                  href="/privacy"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    closeUpgradeModal();
                    navigateToPath('/privacy');
                  }}
                  className="hover:text-white transition-colors underline underline-offset-2"
                >
                  {t('legal.privacy')}
                </a>
                <a
                  href="/refund"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    closeUpgradeModal();
                    navigateToPath('/refund');
                  }}
                  className="hover:text-white transition-colors underline underline-offset-2"
                >
                  {t('legal.refund')}
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}


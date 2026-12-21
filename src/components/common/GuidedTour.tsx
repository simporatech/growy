import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Crown,
  Globe,
  Sparkles,
  X,
} from 'lucide-react';
import { PlanTier } from '../../config/plans';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { Locale, useLanguage } from '../../i18n/LanguageContext';
import { TranslationKey } from '../../i18n/locales/en';

export type TourNavTab =
  | 'overview'
  | 'accounts'
  | 'transactions'
  | 'budgets'
  | 'subscriptions'
  | 'deferred'
  | 'loans'
  | 'intelligence'
  | 'settings'
  | 'admin';

interface TourStep {
  id: string;
  badgeKey: TranslationKey;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  targetTab: TourNavTab;
  targetSelector: string;
  tierTag: 'core' | 'plus' | 'pro';
}

function detectBrowserLocale(): Locale {
  if (typeof navigator === 'undefined') return 'en';
  return navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en';
}

const CORE_STEPS: TourStep[] = [
  {
    id: 'core-language',
    badgeKey: 'tour.badge.core',
    titleKey: 'tour.core.language.title',
    bodyKey: 'tour.core.language.body',
    targetTab: 'overview',
    targetSelector: '',
    tierTag: 'core',
  },
  {
    id: 'core-overview',
    badgeKey: 'tour.badge.core',
    titleKey: 'tour.core.overview.title',
    bodyKey: 'tour.core.overview.body',
    targetTab: 'overview',
    targetSelector: '[data-tour="overview-header"]',
    tierTag: 'core',
  },
  {
    id: 'core-accounts',
    badgeKey: 'tour.badge.core',
    titleKey: 'tour.core.accounts.title',
    bodyKey: 'tour.core.accounts.body',
    targetTab: 'accounts',
    targetSelector: '[data-tour="accounts-cta"]',
    tierTag: 'core',
  },
  {
    id: 'core-transactions',
    badgeKey: 'tour.badge.core',
    titleKey: 'tour.core.transactions.title',
    bodyKey: 'tour.core.transactions.body',
    targetTab: 'transactions',
    targetSelector: '[data-tour="transactions-cta"]',
    tierTag: 'core',
  },
  {
    id: 'core-deferred',
    badgeKey: 'tour.badge.core',
    titleKey: 'tour.core.deferred.title',
    bodyKey: 'tour.core.deferred.body',
    targetTab: 'deferred',
    targetSelector: '[data-tour="deferred-cta"]',
    tierTag: 'core',
  },
  {
    id: 'core-budgets',
    badgeKey: 'tour.badge.core',
    titleKey: 'tour.core.budgets.title',
    bodyKey: 'tour.core.budgets.body',
    targetTab: 'budgets',
    targetSelector: '[data-tour="budgets-cta"]',
    tierTag: 'core',
  },
  {
    id: 'core-recurring-loans',
    badgeKey: 'tour.badge.core',
    titleKey: 'tour.core.recurringLoans.title',
    bodyKey: 'tour.core.recurringLoans.body',
    targetTab: 'subscriptions',
    targetSelector: '[data-tour="subscriptions-header"]',
    tierTag: 'core',
  },
  {
    id: 'core-settings',
    badgeKey: 'tour.badge.core',
    titleKey: 'tour.core.settings.title',
    bodyKey: 'tour.core.settings.body',
    targetTab: 'settings',
    targetSelector: '[data-tour="settings-backup"]',
    tierTag: 'core',
  },
];

const PLUS_STEPS: TourStep[] = [
  {
    id: 'plus-unlock',
    badgeKey: 'tour.badge.plus',
    titleKey: 'tour.plus.unlock.title',
    bodyKey: 'tour.plus.unlock.body',
    targetTab: 'overview',
    targetSelector: '[data-tour="overview-export"]',
    tierTag: 'plus',
  },
];

const PRO_STEPS: TourStep[] = [
  {
    id: 'pro-intelligence',
    badgeKey: 'tour.badge.pro',
    titleKey: 'tour.pro.intelligence.title',
    bodyKey: 'tour.pro.intelligence.body',
    targetTab: 'intelligence',
    targetSelector: '[data-tour="intelligence-header"]',
    tierTag: 'pro',
  },
  {
    id: 'pro-devices',
    badgeKey: 'tour.badge.pro',
    titleKey: 'tour.pro.devices.title',
    bodyKey: 'tour.pro.devices.body',
    targetTab: 'settings',
    targetSelector: '[data-tour="settings-devices"]',
    tierTag: 'pro',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface GuidedTourProps {
  activeTab: TourNavTab;
  onNavigate: (tab: TourNavTab) => void;
}

export function GuidedTour({ activeTab, onNavigate }: GuidedTourProps) {
  const { user, deviceLimitState } = useAuth();
  const {
    tier,
    hasLoadedSubscription,
    completedTours,
    markToursCompleted,
    tourReplayNonce,
    upgradeModalOpen,
  } = useSubscription();
  const { locale, setLocale, t } = useLanguage();

  const [isOpen, setIsOpen] = useState(false);
  const [selectedLang, setSelectedLang] = useState<Locale>(() => detectBrowserLocale());
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [toursToMark, setToursToMark] = useState<PlanTier[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const lastHandledReplayRef = useRef(0);
  const autoCheckedUserRef = useRef<string | null>(null);

  const buildTourForTier = useCallback(
    (includeCore: boolean, targetTier: PlanTier): { nextSteps: TourStep[]; mark: PlanTier[] } => {
      const nextSteps: TourStep[] = [];
      const mark: PlanTier[] = [];

      if (includeCore) {
        nextSteps.push(...CORE_STEPS);
        mark.push('free');
      }
      if (targetTier === 'plus') {
        nextSteps.push(...PLUS_STEPS);
        mark.push('plus');
      } else if (targetTier === 'pro') {
        nextSteps.push(...PRO_STEPS);
        mark.push('pro');
      }
      return { nextSteps, mark };
    },
    []
  );

  // Automatic trigger once subscription row is loaded & blocking modals are clear
  useEffect(() => {
    if (!user || deviceLimitState || !hasLoadedSubscription || upgradeModalOpen || isOpen) {
      return;
    }

    const needCore = !completedTours.includes('free');
    const needPlus = tier === 'plus' && !completedTours.includes('plus');
    const needPro = tier === 'pro' && !completedTours.includes('pro');

    if (!needCore && !needPlus && !needPro) {
      autoCheckedUserRef.current = `${user.id}:${tier}:${completedTours.join(',')}`;
      return;
    }

    const checkKey = `${user.id}:${tier}:${completedTours.join(',')}`;
    if (autoCheckedUserRef.current === checkKey) {
      return;
    }
    autoCheckedUserRef.current = checkKey;

    const { nextSteps, mark } = buildTourForTier(needCore, needPlus || needPro ? tier : 'free');
    if (nextSteps.length > 0) {
      if (needCore) {
        const detected = detectBrowserLocale();
        setSelectedLang(detected);
        setLocale(detected);
      }
      setSteps(nextSteps);
      setToursToMark(mark);
      setStepIndex(0);
      setIsOpen(true);
    }
  }, [
    user,
    deviceLimitState,
    hasLoadedSubscription,
    upgradeModalOpen,
    isOpen,
    completedTours,
    tier,
    buildTourForTier,
    setLocale,
  ]);

  // Manual replay trigger from Settings
  useEffect(() => {
    if (tourReplayNonce === 0 || tourReplayNonce === lastHandledReplayRef.current) return;
    lastHandledReplayRef.current = tourReplayNonce;
    if (!user) return;

    const { nextSteps, mark } = buildTourForTier(true, tier);
    setSelectedLang(locale);
    setSteps(nextSteps);
    setToursToMark(mark);
    setStepIndex(0);
    setIsOpen(true);
  }, [tourReplayNonce, user, tier, locale, buildTourForTier]);

  const currentStep = steps[stepIndex] ?? null;

  const measureTarget = useCallback(() => {
    if (!isOpen || !currentStep || !currentStep.targetSelector) {
      setSpotlightRect(null);
      return;
    }
    const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
    if (!el) {
      setSpotlightRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setSpotlightRect(null);
      return;
    }
    const pad = 8;
    setSpotlightRect({
      top: Math.max(8, rect.top - pad),
      left: Math.max(8, rect.left - pad),
      width: Math.min(window.innerWidth - 16, rect.width + pad * 2),
      height: Math.min(window.innerHeight - 16, rect.height + pad * 2),
    });
  }, [isOpen, currentStep]);

  // Navigate to step's tab, scroll target smoothly into view, and measure
  useEffect(() => {
    if (!isOpen || !currentStep) return;

    if (activeTab !== currentStep.targetTab) {
      onNavigate(currentStep.targetTab);
    }

    if (!currentStep.targetSelector) {
      setSpotlightRect(null);
      return;
    }

    const scrollTimer = window.setTimeout(() => {
      const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
      measureTarget();
    }, 180);

    const settleTimer = window.setTimeout(() => {
      measureTarget();
    }, 440);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(settleTimer);
    };
  }, [isOpen, currentStep, activeTab, onNavigate, measureTarget]);

  // Re-measure on resize or scroll
  useEffect(() => {
    if (!isOpen) return;
    const handleResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      measureTarget();
    };
    const handleScroll = () => measureTarget();
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen, measureTarget]);

  const handleCloseAndComplete = useCallback(() => {
    if (currentStep?.id === 'core-language') {
      setLocale(selectedLang);
    }
    setIsOpen(false);
    setSpotlightRect(null);
    if (toursToMark.length > 0) {
      void markToursCompleted(toursToMark);
    }
  }, [currentStep?.id, selectedLang, setLocale, toursToMark, markToursCompleted]);

  // Escape key dismisses & marks completed
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseAndComplete();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleCloseAndComplete]);

  const cardStyle = useMemo((): React.CSSProperties | undefined => {
    if (!spotlightRect || viewport.w < 640) return undefined;

    const cardWidth = Math.min(410, viewport.w - 32);
    const estimatedCardHeight = 250;
    const gap = 16;

    const spaceBelow = viewport.h - (spotlightRect.top + spotlightRect.height);
    const spaceAbove = spotlightRect.top;

    let top: number;
    if (spaceBelow >= estimatedCardHeight + gap) {
      top = spotlightRect.top + spotlightRect.height + gap;
    } else if (spaceAbove >= estimatedCardHeight + gap) {
      top = spotlightRect.top - estimatedCardHeight - gap;
    } else {
      top = Math.max(16, Math.min(viewport.h - estimatedCardHeight - 16, spotlightRect.top + 16));
    }

    const centeredLeft = spotlightRect.left + spotlightRect.width / 2 - cardWidth / 2;
    const left = Math.max(16, Math.min(viewport.w - cardWidth - 16, centeredLeft));

    return {
      position: 'fixed',
      top,
      left,
      width: cardWidth,
    };
  }, [spotlightRect, viewport]);

  if (!isOpen || !currentStep || typeof document === 'undefined') {
    return null;
  }

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  const isMobile = viewport.w < 640;
  const mobileDockTop =
    isMobile &&
    spotlightRect !== null &&
    spotlightRect.top + spotlightRect.height / 2 > viewport.h * 0.52;

  const tierIcon =
    currentStep.tierTag === 'pro' ? (
      <Sparkles className="h-3.5 w-3.5 text-dynamic-accent shrink-0" />
    ) : currentStep.tierTag === 'plus' ? (
      <Crown className="h-3.5 w-3.5 text-dynamic-accent shrink-0" />
    ) : (
      <Compass className="h-3.5 w-3.5 text-dynamic-accent shrink-0" />
    );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="growy-tour-title"
      className="fixed inset-0 z-[9999] pointer-events-auto"
    >
      {/* Backdrop + Spotlight Cutout */}
      {spotlightRect ? (
        <>
          <div
            aria-hidden="true"
            onClick={handleCloseAndComplete}
            className="fixed inset-0 transition-all duration-300"
            style={{
              backgroundColor: 'transparent',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed rounded-2xl transition-all duration-300 ease-out"
            style={{
              top: spotlightRect.top,
              left: spotlightRect.left,
              width: spotlightRect.width,
              height: spotlightRect.height,
              boxShadow: '0 0 0 9999px rgba(10, 10, 14, 0.78)',
              border: '2px solid var(--accent-color)',
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          onClick={handleCloseAndComplete}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm"
        />
      )}

      {/* Coachmark Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentStep.id}
          initial={{ opacity: 0, y: 10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.97 }}
          transition={{ duration: 0.18 }}
          style={cardStyle}
          className={
            cardStyle
              ? 'z-[9999] rounded-3xl border border-white/[0.14] bg-[#242426]/95 backdrop-blur-2xl p-5 shadow-[0_28px_64px_-12px_rgba(0,0,0,0.75)]'
              : spotlightRect && isMobile
                ? `fixed left-3 right-3 ${
                    mobileDockTop
                      ? 'top-[calc(0.75rem+env(safe-area-inset-top))]'
                      : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom))]'
                  } z-[9999] rounded-3xl border border-white/[0.14] bg-[#242426]/95 backdrop-blur-2xl p-5 shadow-[0_28px_64px_-12px_rgba(0,0,0,0.75)]`
                : 'fixed inset-0 z-[9999] flex items-center justify-center p-4 pointer-events-none'
          }
        >
          <div
            className={
              !cardStyle && !spotlightRect
                ? 'pointer-events-auto w-full max-w-[410px] rounded-3xl border border-white/[0.14] bg-[#242426]/95 backdrop-blur-2xl p-5 shadow-[0_28px_64px_-12px_rgba(0,0,0,0.75)]'
                : 'w-full'
            }
          >
            {/* Header row: Badge + Step count + Close */}
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.05] px-2.5 py-1 text-xs font-medium text-[#E4E4E7]">
                {tierIcon}
                <span>{t(currentStep.badgeKey)}</span>
                <span className="text-[#71717A]">·</span>
                <span className="tabular-nums text-[#B8B8BE]">
                  {t('tour.stepCounter')
                    .replace('{current}', String(stepIndex + 1))
                    .replace('{total}', String(steps.length))}
                </span>
              </div>

              <button
                type="button"
                onClick={handleCloseAndComplete}
                aria-label={t('tour.skip')}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#B8B8BE] hover:bg-white/[0.08] hover:text-white transition-colors shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Title & Description */}
            <h2
              id="growy-tour-title"
              className="mt-3 font-display text-lg font-semibold text-white leading-snug"
            >
              {t(currentStep.titleKey)}
            </h2>
            <p className="mt-1.5 text-sm text-[#B8B8BE] leading-relaxed">
              {t(currentStep.bodyKey)}
            </p>

            {/* Step 0 Language Picker (Auto-detected + live switch) */}
            {currentStep.id === 'core-language' && (
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {(['es', 'en'] as const).map((langOption) => {
                  const active = selectedLang === langOption;
                  return (
                    <button
                      key={langOption}
                      type="button"
                      onClick={() => {
                        setSelectedLang(langOption);
                        setLocale(langOption);
                      }}
                      aria-pressed={active}
                      className={`min-h-[48px] flex items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-semibold transition-all active:scale-[0.98] ${
                        active
                          ? 'border-[#97f2cc]/60 bg-[#97f2cc]/15 text-[#97f2cc]'
                          : 'border-white/[0.1] bg-black/25 text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <Globe className="h-4 w-4 shrink-0" />
                      <span>{langOption === 'es' ? 'Español' : 'English'}</span>
                      {active && <Check className="h-4 w-4 shrink-0 stroke-[2.5]" />}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Progress bar */}
            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full rounded-full bg-dynamic-accent transition-all duration-300"
                style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }}
              />
            </div>

            {/* Footer Controls */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleCloseAndComplete}
                className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#B8B8BE] hover:bg-white/[0.06] hover:text-white transition-colors whitespace-nowrap"
              >
                {t('tour.skip')}
              </button>

              <div className="flex items-center gap-2">
                {!isFirst && (
                  <button
                    type="button"
                    onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3.5 text-xs font-medium text-white hover:bg-white/[0.1] active:scale-[0.98] transition-all whitespace-nowrap"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{t('tour.back')}</span>
                  </button>
                )}

                {!isLast ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (currentStep.id === 'core-language') {
                        setLocale(selectedLang);
                      }
                      setStepIndex((i) => Math.min(steps.length - 1, i + 1));
                    }}
                    style={{ color: 'var(--accent-foreground)' }}
                    className="bg-dynamic-accent min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap"
                  >
                    <span>{t('tour.next')}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCloseAndComplete}
                    style={{ color: 'var(--accent-foreground)' }}
                    className="bg-dynamic-accent min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap"
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>{t('tour.finish')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>,
    document.body
  );
}


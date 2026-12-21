import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Crown, Mail, Sparkles } from 'lucide-react';
import { BillingCycle, PLAN_DEFINITIONS, PlanTier } from '../../config/plans';
import { Locale, useLanguage } from '../../i18n/LanguageContext';
import { navigateToPath } from '../../utils/legalRoute';

function formatLimit(n: number, es: boolean): string {
  if (!Number.isFinite(n)) return es ? 'Ilimitado' : 'Unlimited';
  return String(n);
}

export function PricingPage() {
  const { locale, setLocale, t } = useLanguage();
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const es = locale === 'es';

  useEffect(() => {
    document.title = es ? 'Precios · Growy' : 'Pricing · Growy';
  }, [es]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigateToPath(path);
  };

  const tiers: Array<{
    tier: PlanTier;
    name: string;
    subtitle: string;
    badge?: string;
    highlight?: boolean;
    ctaLabel: string;
    features: string[];
  }> = [
    {
      tier: 'free',
      name: 'Free',
      subtitle: es
        ? 'Todo lo esencial para organizar tus finanzas personales.'
        : 'Everything essential to organize your personal finances.',
      ctaLabel: es ? 'Comenzar gratis' : 'Start Free',
      features: [
        es
          ? `Hasta ${formatLimit(PLAN_DEFINITIONS.free.limits.maxAccounts, true)} cuentas`
          : `Up to ${formatLimit(PLAN_DEFINITIONS.free.limits.maxAccounts, false)} accounts`,
        es
          ? `${formatLimit(PLAN_DEFINITIONS.free.limits.maxMonthlyTransactions, true)} movimientos al mes`
          : `${formatLimit(PLAN_DEFINITIONS.free.limits.maxMonthlyTransactions, false)} transactions / month`,
        es
          ? `${formatLimit(PLAN_DEFINITIONS.free.limits.maxBudgets, true)} presupuestos y ${formatLimit(PLAN_DEFINITIONS.free.limits.maxGoals, true)} metas`
          : `${formatLimit(PLAN_DEFINITIONS.free.limits.maxBudgets, false)} budgets & ${formatLimit(PLAN_DEFINITIONS.free.limits.maxGoals, false)} goals`,
        es
          ? `${formatLimit(PLAN_DEFINITIONS.free.limits.maxAiQuestionsPerMonth, true)} consultas Growy Intelligence / mes`
          : `${formatLimit(PLAN_DEFINITIONS.free.limits.maxAiQuestionsPerMonth, false)} Growy Intelligence queries / month`,
        es
          ? `${PLAN_DEFINITIONS.free.limits.maxDevices} dispositivo simultáneo · Sincronización en la nube`
          : `${PLAN_DEFINITIONS.free.limits.maxDevices} simultaneous device · Cloud sync included`,
      ],
    },
    {
      tier: 'plus',
      name: 'Growy Plus',
      subtitle: es
        ? 'Mayor control con automatización, diferidos y exportación.'
        : 'Deeper control with automation, deferred plans, and exports.',
      badge: es ? 'Popular' : 'Popular',
      ctaLabel: es ? 'Elegir Growy Plus' : 'Choose Growy Plus',
      features: [
        es
          ? `Hasta ${formatLimit(PLAN_DEFINITIONS.plus.limits.maxAccounts, true)} cuentas`
          : `Up to ${formatLimit(PLAN_DEFINITIONS.plus.limits.maxAccounts, false)} accounts`,
        es
          ? `${formatLimit(PLAN_DEFINITIONS.plus.limits.maxMonthlyTransactions, true)} movimientos al mes`
          : `${formatLimit(PLAN_DEFINITIONS.plus.limits.maxMonthlyTransactions, false)} transactions / month`,
        es
          ? `${formatLimit(PLAN_DEFINITIONS.plus.limits.maxBudgets, true)} presupuestos y ${formatLimit(PLAN_DEFINITIONS.plus.limits.maxGoals, true)} metas`
          : `${formatLimit(PLAN_DEFINITIONS.plus.limits.maxBudgets, false)} budgets & ${formatLimit(PLAN_DEFINITIONS.plus.limits.maxGoals, false)} goals`,
        es
          ? `${PLAN_DEFINITIONS.plus.limits.maxRecurring} recurrentes, ${PLAN_DEFINITIONS.plus.limits.maxDeferred} diferidos y ${PLAN_DEFINITIONS.plus.limits.maxLoans} préstamos`
          : `${PLAN_DEFINITIONS.plus.limits.maxRecurring} recurring, ${PLAN_DEFINITIONS.plus.limits.maxDeferred} deferred & ${PLAN_DEFINITIONS.plus.limits.maxLoans} loans`,
        es
          ? `${PLAN_DEFINITIONS.plus.limits.maxAiQuestionsPerMonth} consultas Growy Intelligence / mes`
          : `${PLAN_DEFINITIONS.plus.limits.maxAiQuestionsPerMonth} Growy Intelligence queries / month`,
        es ? 'Exportación Excel y PDF' : 'Excel & PDF report exports',
        es
          ? `Hasta ${PLAN_DEFINITIONS.plus.limits.maxDevices} dispositivos simultáneos`
          : `Up to ${PLAN_DEFINITIONS.plus.limits.maxDevices} simultaneous devices`,
      ],
    },
    {
      tier: 'pro',
      name: 'Growy Pro',
      subtitle: es
        ? 'Libertad total sin límites para tus finanzas multimoneda.'
        : 'Unlimited freedom for complete multi-currency finance control.',
      badge: es ? 'Prueba gratis 30 días' : '30-Day Free Trial',
      highlight: true,
      ctaLabel: es ? 'Comenzar prueba Pro' : 'Start Pro Trial',
      features: [
        es ? 'Cuentas y movimientos ilimitados' : 'Unlimited accounts & transactions',
        es ? 'Presupuestos y metas ilimitados' : 'Unlimited budgets & savings goals',
        es
          ? 'Recurrentes, diferidos y préstamos ilimitados'
          : 'Unlimited recurring, deferred plans & loans',
        es
          ? 'Growy Intelligence ilimitado'
          : 'Unlimited Growy Intelligence queries',
        es ? 'Exportación Excel y PDF ilimitada' : 'Unlimited Excel & PDF report exports',
        es
          ? `Hasta ${PLAN_DEFINITIONS.pro.limits.maxDevices} dispositivos simultáneos`
          : `Up to ${PLAN_DEFINITIONS.pro.limits.maxDevices} simultaneous devices`,
      ],
    },
  ];

  return (
    <div className="ambient-bg min-h-screen text-white px-4 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:py-12">
      <div className="mx-auto max-w-5xl space-y-10">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="inline-flex h-11 items-center gap-2 rounded-2xl border border-white/[0.1] bg-[#333333]/80 px-4 text-xs font-semibold text-white hover:bg-[#333333] transition-colors"
            >
              <ArrowLeft className="h-4 w-4 text-[#97f2cc]" />
              <span>{es ? 'Ir a Growy' : 'Go to Growy'}</span>
            </a>

            <div className="flex items-center gap-2 pl-1">
              <img
                src="/assets/brand/growy-logo.png"
                alt="Growy"
                className="h-8 w-8 rounded-lg object-contain"
              />
              <span className="font-display text-base font-bold tracking-[0.12em] text-white">
                GR<span className="text-[#97f2cc]">O</span>WY
              </span>
            </div>
          </div>

          <div
            role="group"
            aria-label={es ? 'Idioma' : 'Language'}
            className="inline-flex items-center rounded-full border border-white/[0.08] bg-[#333333]/80 p-1"
          >
            {(['en', 'es'] as Locale[]).map((lang) => {
              const active = locale === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLocale(lang)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wide transition-colors ${
                    active ? 'bg-[#97f2cc] text-[#1a1a1a]' : 'text-[#A3A3A3] hover:text-white'
                  }`}
                >
                  {lang}
                </button>
              );
            })}
          </div>
        </header>

        {/* Hero Heading & Billing Toggle */}
        <section className="text-center space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#97f2cc]/30 bg-[#97f2cc]/10 px-3.5 py-1.5 text-xs font-semibold text-[#97f2cc]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {es
                ? 'Planes simples y transparentes'
                : 'Simple, transparent pricing'}
            </span>
          </div>

          <div className="space-y-2.5 max-w-2xl mx-auto">
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
              {es
                ? 'Finanzas personales con claridad total'
                : 'Personal finance with total clarity'}
            </h1>
            <p className="text-sm sm:text-base text-[#B8B8BE] leading-relaxed">
              {es
                ? 'Controla cuentas multimoneda, movimientos, diferidos, presupuestos y préstamos en un solo lugar. Cancela cuando quieras.'
                : 'Manage multi-currency accounts, transactions, deferred plans, budgets, and loans in one place. Cancel anytime.'}
            </p>
          </div>

          {/* Monthly / Yearly Toggle */}
          <div className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#333333]/80 p-1.5">
            <button
              type="button"
              onClick={() => setCycle('monthly')}
              aria-pressed={cycle === 'monthly'}
              className={`min-h-[40px] rounded-full px-5 text-xs sm:text-sm font-semibold transition-colors ${
                cycle === 'monthly'
                  ? 'bg-[#97f2cc] text-[#1a1a1a]'
                  : 'text-[#B8B8BE] hover:text-white'
              }`}
            >
              {es ? 'Mensual' : 'Monthly'}
            </button>
            <button
              type="button"
              onClick={() => setCycle('yearly')}
              aria-pressed={cycle === 'yearly'}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-full px-5 text-xs sm:text-sm font-semibold transition-colors ${
                cycle === 'yearly'
                  ? 'bg-[#97f2cc] text-[#1a1a1a]'
                  : 'text-[#B8B8BE] hover:text-white'
              }`}
            >
              <span>{es ? 'Anual' : 'Yearly'}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  cycle === 'yearly'
                    ? 'bg-[#1a1a1a]/15 text-[#1a1a1a]'
                    : 'bg-[#97f2cc]/15 text-[#97f2cc]'
                }`}
              >
                {es ? 'Ahorra 33%' : 'Save 33%'}
              </span>
            </button>
          </div>
        </section>

        {/* Pricing Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {tiers.map((item) => {
            const def = PLAN_DEFINITIONS[item.tier];
            const monthlyEquiv =
              cycle === 'yearly' && def.yearlyPriceUsd > 0
                ? (def.yearlyPriceUsd / 12).toFixed(2)
                : null;
            const displayPrice =
              cycle === 'yearly'
                ? `$${def.yearlyPriceUsd === 0 ? '0' : def.yearlyPriceUsd.toFixed(2)}`
                : `$${def.monthlyPriceUsd === 0 ? '0' : def.monthlyPriceUsd.toFixed(2)}`;
            const periodLabel = cycle === 'yearly' ? (es ? '/año' : '/yr') : (es ? '/mes' : '/mo');

            return (
              <article
                key={item.tier}
                className={`glass-card flex flex-col justify-between p-6 sm:p-7 space-y-6 ${
                  item.highlight
                    ? 'border-[#97f2cc]/50 bg-[#333333]/75'
                    : 'border-white/[0.1]'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {item.highlight && <Crown className="h-5 w-5 text-[#97f2cc] shrink-0" />}
                      <h2 className="font-display text-xl font-bold text-white">{item.name}</h2>
                    </div>
                    {item.badge && (
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                          item.highlight
                            ? 'border-[#97f2cc]/45 bg-[#97f2cc]/15 text-[#97f2cc]'
                            : 'border-white/[0.12] bg-white/[0.06] text-[#E4E4E7]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-[#B8B8BE] leading-relaxed">{item.subtitle}</p>

                  <div className="pt-2 border-t border-white/[0.08]">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-display text-4xl font-bold tracking-tight text-white tabular-nums">
                        {displayPrice}
                      </span>
                      <span className="text-sm text-[#A3A3A3]">{periodLabel}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#8E8E93] tabular-nums min-h-[18px]">
                      {monthlyEquiv
                        ? es
                          ? `Equivalente a $${monthlyEquiv}/mes · Facturación anual (USD)`
                          : `Equivalent to $${monthlyEquiv}/mo · Billed annually (USD)`
                        : def.monthlyPriceUsd === 0
                          ? es
                            ? 'Gratis para siempre · Sin tarjeta'
                            : 'Free forever · No credit card required'
                          : es
                            ? 'Facturación mensual en USD'
                            : 'Billed monthly in USD'}
                    </p>
                  </div>

                  <ul className="space-y-2.5 pt-1">
                    {item.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-sm text-[#E4E4E7]">
                        <Check className="h-4 w-4 text-[#97f2cc] shrink-0 mt-0.5 stroke-[2.5]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href="/"
                  onClick={(e) => handleLinkClick(e, '/')}
                  className={`min-h-[46px] w-full inline-flex items-center justify-center rounded-xl px-4 text-sm font-semibold transition-colors ${
                    item.highlight
                      ? 'bg-[#97f2cc] text-[#1a1a1a] hover:bg-[#82e6bc]'
                      : 'border border-white/[0.14] bg-white/[0.06] text-white hover:bg-white/[0.12]'
                  }`}
                >
                  {item.ctaLabel}
                </a>
              </article>
            );
          })}
        </section>

        {/* Minimal Footer */}
        <footer className="border-t border-white/[0.08] pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#A3A3A3]">
          <div className="text-center sm:text-left space-y-1">
            <p className="text-white/90 font-medium">
              <span className="font-bold tracking-[0.12em]">
                SIMP<span className="text-[#97f2cc]">O</span>RA
              </span>{' '}
              Tech · {es ? 'Facturación segura gestionada por Paddle' : 'Secure billing powered by Paddle'}
            </p>
            <p className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-[#97f2cc]" />
              <a
                href="mailto:jdubon@simpora.dev"
                className="hover:text-white transition-colors"
              >
                jdubon@simpora.dev
              </a>
            </p>
          </div>

          <nav aria-label="Legal links" className="flex flex-wrap items-center justify-center gap-4">
            <a
              href="/terms"
              onClick={(e) => handleLinkClick(e, '/terms')}
              className="hover:text-white transition-colors"
            >
              {t('legal.terms')}
            </a>
            <a
              href="/privacy"
              onClick={(e) => handleLinkClick(e, '/privacy')}
              className="hover:text-white transition-colors"
            >
              {t('legal.privacy')}
            </a>
            <a
              href="/refund"
              onClick={(e) => handleLinkClick(e, '/refund')}
              className="hover:text-white transition-colors"
            >
              {t('legal.refund')}
            </a>
          </nav>
        </footer>
      </div>
    </div>
  );
}


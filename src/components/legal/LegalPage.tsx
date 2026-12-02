import React from 'react';
import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';
import { LEGAL_DOCUMENTS } from '../../data/legalContent';
import { Locale, useLanguage } from '../../i18n/LanguageContext';
import { LegalDocKey, navigateToPath } from '../../utils/legalRoute';

interface LegalPageProps {
  doc: LegalDocKey;
}

const LEGAL_TABS: Array<{ key: LegalDocKey; path: string }> = [
  { key: 'terms', path: '/terms' },
  { key: 'privacy', path: '/privacy' },
  { key: 'refund', path: '/refund' },
];

export function LegalPage({ doc }: LegalPageProps) {
  const { locale, setLocale, t } = useLanguage();
  const content = LEGAL_DOCUMENTS[locale][doc];

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigateToPath(path);
  };

  return (
    <div className="ambient-bg min-h-screen text-white px-4 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))] sm:py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Top Bar: Back + Logo + Language Toggle */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="inline-flex h-11 items-center gap-2 rounded-2xl border border-white/[0.1] bg-[#333333]/80 px-4 text-xs font-semibold text-white hover:bg-[#333333] transition-colors"
            >
              <ArrowLeft className="h-4 w-4 text-[#97f2cc]" />
              <span>{locale === 'es' ? 'Volver a Growy' : 'Back to Growy'}</span>
            </a>

            <div className="flex items-center gap-2 pl-1">
              <img
                src="/assets/brand/growy-logo.png"
                alt="Growy"
                className="h-7 w-7 rounded-lg object-contain"
              />
              <span className="font-display text-sm font-bold tracking-[0.12em] text-white">
                GR<span className="text-[#97f2cc]">O</span>WY
              </span>
            </div>
          </div>

          <div
            role="group"
            aria-label={locale === 'es' ? 'Idioma' : 'Language'}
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

        {/* Legal Route Tabs */}
        <nav
          aria-label="Legal documents"
          className="grid grid-cols-3 gap-2 rounded-2xl border border-white/[0.08] bg-[#333333]/60 p-1.5"
        >
          {LEGAL_TABS.map((tab) => {
            const active = doc === tab.key;
            return (
              <a
                key={tab.key}
                href={tab.path}
                onClick={(e) => handleLinkClick(e, tab.path)}
                className={`flex h-10 items-center justify-center rounded-xl px-3 text-center text-xs sm:text-sm font-semibold transition-all ${
                  active
                    ? 'bg-[#97f2cc] text-[#1a1a1a] shadow-sm'
                    : 'text-[#D1D1D6] hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                {t(`legal.${tab.key}` as const)}
              </a>
            );
          })}
        </nav>

        {/* Main Document Card */}
        <main className="rounded-3xl border border-white/[0.1] bg-[#333333] p-6 sm:p-10 shadow-2xl space-y-8">
          <div className="space-y-4 border-b border-white/[0.08] pb-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#97f2cc]/40 bg-[#97f2cc]/10 px-3 py-1 text-xs font-semibold text-[#97f2cc]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {content.badge}
              </span>
              <span className="text-xs text-[#A3A3A3]">
                {content.effectiveDateLabel}:{' '}
                <strong className="text-white font-semibold">{content.effectiveDateValue}</strong>
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {content.title}
            </h1>

            <p className="text-sm sm:text-base leading-relaxed text-[#D1D1D6]">{content.intro}</p>
          </div>

          <div className="space-y-7">
            {content.sections.map((section) => (
              <section key={section.heading} className="space-y-3">
                <h2 className="font-display text-base sm:text-lg font-semibold text-white">
                  {section.heading}
                </h2>
                {section.paragraphs.map((paragraph, idx) => (
                  <p key={idx} className="text-sm leading-relaxed text-[#D1D1D6]">
                    {paragraph}
                  </p>
                ))}
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="space-y-2 pl-5 list-disc marker:text-[#97f2cc]">
                    {section.bullets.map((bullet, idx) => (
                      <li key={idx} className="text-sm leading-relaxed text-[#D1D1D6]">
                        {bullet}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {/* Contact & SIMPORA Footer */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#1a1a1a]/70 p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Mail className="h-4 w-4 text-[#97f2cc]" />
              <span>{content.contactHeading}</span>
            </div>
            <p className="text-xs sm:text-sm text-[#D1D1D6] leading-relaxed">
              {content.contactBody}
            </p>
          </div>
        </main>

        <footer className="text-center text-xs text-[#A3A3A3] pb-4">
          Powered by{' '}
          <span className="font-display font-bold tracking-wider text-white">
            SIMP<span className="text-[#97f2cc]">O</span>RA
          </span>{' '}
          · © {new Date().getFullYear()} SIMPORA Tech
        </footer>
      </div>
    </div>
  );
}

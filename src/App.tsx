import React, { useEffect } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CurrencyProvider } from './context/CurrencyContext';
import { SubscriptionProvider, useSubscription } from './context/SubscriptionContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { AuthScreen } from './components/auth/AuthScreen';
import { DeviceLimitModal } from './components/auth/DeviceLimitModal';
import { UpgradeModal } from './components/common/UpgradeModal';
import { AppShell } from './components/layout/AppShell';
import { LegalPage } from './components/legal/LegalPage';
import { useLegalRoute, usePricingRoute } from './utils/legalRoute';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="ambient-bg min-h-screen flex items-center justify-center p-4">
          <div className="glass-card max-w-md w-full p-6 text-center space-y-4">
            <h1 className="font-display text-lg font-semibold text-white">
              Something went wrong
            </h1>
            <p className="text-xs text-[#A3A3A3] break-words">
              {this.state.error.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="bg-dynamic-accent rounded-xl px-4 py-2 text-xs font-semibold text-[#1A1A1C] hover:opacity-90 active:scale-95 transition-all"
            >
              Reload Growy
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const { user, isLoading, passwordResetSuccess, clearPasswordResetSuccess } = useAuth();
  const { openUpgradeModal } = useSubscription();
  const { locale, t } = useLanguage();
  const legalDoc = useLegalRoute();
  const isPricing = usePricingRoute();

  useEffect(() => {
    if (!passwordResetSuccess) return;
    const timer = window.setTimeout(() => clearPasswordResetSuccess(), 5000);
    return () => window.clearTimeout(timer);
  }, [passwordResetSuccess, clearPasswordResetSuccess]);

  useEffect(() => {
    if (isPricing) {
      openUpgradeModal();
      document.title = locale === 'es' ? 'Precios · Growy' : 'Pricing · Growy';
    }
  }, [isPricing, openUpgradeModal, locale]);

  if (legalDoc) {
    return <LegalPage doc={legalDoc} />;
  }

  if (isLoading) {
    return (
      <div className="ambient-bg min-h-screen flex items-center justify-center">
        <div
          className="h-6 w-6 rounded-full border-2 animate-spin"
          style={{
            borderColor: 'color-mix(in srgb, var(--accent-color) 25%, transparent)',
            borderTopColor: 'var(--accent-color)',
          }}
        />
      </div>
    );
  }

  return (
    <>
      {user ? <AppShell /> : <AuthScreen />}
      <DeviceLimitModal />
      <UpgradeModal />
      {passwordResetSuccess && (
        <div
          role="status"
          className="fixed top-4 right-4 z-[90] max-w-sm flex items-center gap-3 rounded-2xl border border-[#97f2cc]/40 bg-[#333333]/95 backdrop-blur-xl px-4 py-3 text-xs font-medium text-white shadow-2xl"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#97f2cc]" />
          <span className="leading-relaxed">{t('auth.resetSuccessToast')}</span>
          <button
            type="button"
            onClick={clearPasswordResetSuccess}
            aria-label="Close"
            className="ml-1 shrink-0 rounded-lg p-1 text-[#A3A3A3] hover:text-white transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <LanguageProvider>
          <ThemeProvider>
            <CurrencyProvider>
              <SubscriptionProvider>
                <AppContent />
              </SubscriptionProvider>
            </CurrencyProvider>
          </ThemeProvider>
        </LanguageProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}

export default App;

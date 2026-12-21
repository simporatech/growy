import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Archive,
  Check,
  ChevronRight,
  Compass,
  Crown,
  Download,
  Globe,
  LogOut,
  Monitor,
  Palette,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { getSwatchCheckColor } from '../../config/colors';
import { isValidStandardUsername, normalizeUsername } from '../../utils/username';
import { useAuth } from '../../context/AuthContext';
import { getPlanLimits } from '../../config/plans';
import { SUPPORTED_CURRENCIES, useCurrency } from '../../context/CurrencyContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useTheme } from '../../context/ThemeContext';
import { Locale, useLanguage } from '../../i18n/LanguageContext';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { UserDeviceSession } from '../../utils/deviceSession';
import { navigateToPath } from '../../utils/legalRoute';
import { formatRelativeActive } from '../auth/DeviceLimitModal';
import { GlassSelectModal } from '../common/GlassSelectModal';
import { sortOptionsAlpha } from '../../utils/sortUtils';
import { GlassColorPicker } from './GlassColorPicker';

const CONTAINER_VARIANTS = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

const CARD_VARIANTS = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 320, damping: 28 },
  },
};

function formatRateValue(rate: number, code: string): string {
  const decimals = code === 'JPY' || code === 'PYG' || code === 'CLP' ? 2 : 4;
  return rate.toFixed(decimals);
}

export function SettingsView() {
  const {
    user,
    deleteAccount,
    exportUserBackup,
    importUserBackup,
    resetFinancialData,
    activeDeviceId,
    refreshActiveDevices,
    revokeDevice,
    revokeOtherDevices,
  } = useAuth();
  const { accentColor, setAccentColor, presets } = useTheme();
  const { currency, setCurrency, getRateFor, lastUpdated, isRefreshing, rateError, refreshRates } =
    useCurrency();
  const { locale, setLocale, t } = useLanguage();
  const {
    tier,
    status,
    trialEndsAt,
    currentPeriodEnd,
    cancelAtPeriodEnd,
    isLifetime,
    hasPaddleCustomer,
    hasPaddleSubscription,
    limits,
    usage,
    openUpgradeModal,
    cancelSubscription,
    resumeSubscription,
    openBillingPortal,
    triggerTourReplay,
    username: currentUsername,
    updateUsername,
  } = useSubscription();

  const [usernameInput, setUsernameInput] = useState(currentUsername);
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');
  const [isSavingUsername, setIsSavingUsername] = useState(false);
  const [usernameFeedback, setUsernameFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setUsernameInput(currentUsername);
  }, [currentUsername]);

  useEffect(() => {
    const norm = normalizeUsername(usernameInput);
    const currentNorm = normalizeUsername(currentUsername);
    if (!norm || norm === currentNorm) {
      setUsernameStatus('idle');
      return;
    }
    if (!isValidStandardUsername(norm)) {
      setUsernameStatus('invalid');
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setUsernameStatus('idle');
      return;
    }
    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(() => {
      void (async () => {
        const { data, error: rpcErr } = await supabase!.rpc('check_username_available', {
          p_username: norm,
        });
        if (cancelled) return;
        if (rpcErr) {
          setUsernameStatus('idle');
        } else {
          setUsernameStatus(data ? 'available' : 'taken');
        }
      })();
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [usernameInput, currentUsername]);

  const handleSaveUsername = async () => {
    const norm = normalizeUsername(usernameInput);
    setUsernameFeedback(null);
    if (!isValidStandardUsername(norm)) {
      setUsernameFeedback({ type: 'error', message: t('auth.errorInvalidUsername') });
      return;
    }
    setIsSavingUsername(true);
    const res = await updateUsername(norm);
    setIsSavingUsername(false);
    if (res.ok) {
      setUsernameStatus('idle');
      setUsernameFeedback({ type: 'success', message: t('settings.usernameSaved') });
    } else {
      const msg =
        res.error === 'auth.errorUsernameTaken'
          ? t('auth.errorUsernameTaken')
          : res.error === 'auth.errorInvalidUsername'
            ? t('auth.errorInvalidUsername')
            : res.error || t('auth.errorGeneric');
      setUsernameFeedback({ type: 'error', message: msg });
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [pendingBackupFile, setPendingBackupFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState('');
  const [cancelSubModalOpen, setCancelSubModalOpen] = useState(false);
  const [subActionBusy, setSubActionBusy] = useState(false);
  const [subActionError, setSubActionError] = useState<string | null>(null);
  const [subActionNotice, setSubActionNotice] = useState<string | null>(null);
  const [deviceSessions, setDeviceSessions] = useState<UserDeviceSession[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [revokingDeviceId, setRevokingDeviceId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !user?.id) return;
    let mounted = true;
    setDevicesLoading(true);
    void refreshActiveDevices()
      .then((rows) => {
        if (mounted) setDeviceSessions(rows);
      })
      .finally(() => {
        if (mounted) setDevicesLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [user?.id, refreshActiveDevices]);

  useEffect(() => {
    if (!backupStatus) return;
    const timer = window.setTimeout(() => setBackupStatus(null), 4500);
    return () => window.clearTimeout(timer);
  }, [backupStatus]);

  useEffect(() => {
    if (!currencyModalOpen && !deleteModalOpen && !pendingBackupFile && !clearModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCurrencyModalOpen(false);
        setDeleteModalOpen(false);
        setPendingBackupFile(null);
        setClearModalOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [currencyModalOpen, deleteModalOpen, pendingBackupFile, clearModalOpen]);

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as Record<string, unknown> | null;
      const profileObj =
        parsed?.profile && typeof parsed.profile === 'object'
          ? (parsed.profile as Record<string, unknown>)
          : null;
      const dataCandidate =
        parsed?.data && typeof parsed.data === 'object'
          ? (parsed.data as Record<string, unknown>)
          : profileObj?.data && typeof profileObj.data === 'object'
            ? (profileObj.data as Record<string, unknown>)
            : null;

      if (
        !dataCandidate ||
        !Array.isArray(dataCandidate.accounts) ||
        !Array.isArray(dataCandidate.transactions) ||
        !Array.isArray(dataCandidate.budgets)
      ) {
        setBackupStatus({ type: 'error', message: t('settings.backupInvalidFile') });
        return;
      }

      setPendingBackupFile(file);
    } catch {
      setBackupStatus({ type: 'error', message: t('settings.backupInvalidFile') });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackupFile) return;
    setIsImporting(true);
    const result = await importUserBackup(pendingBackupFile);
    setIsImporting(false);
    setPendingBackupFile(null);
    if (result.ok) {
      setBackupStatus({ type: 'success', message: t('settings.backupRestored') });
    } else {
      setBackupStatus({
        type: 'error',
        message: t(
          (result.errorKey as 'settings.backupInvalidFile') ?? 'settings.backupInvalidFile'
        ),
      });
    }
  };

  const expectedClearWord = locale === 'es' ? 'BORRAR' : 'CLEAR';

  const selectedMeta = useMemo(
    () => SUPPORTED_CURRENCIES.find((c) => c.code === currency) ?? SUPPORTED_CURRENCIES[0],
    [currency]
  );

  const currencyOptions = useMemo(
    () =>
      sortOptionsAlpha(
        SUPPORTED_CURRENCIES.map((item) => ({
          id: item.code,
          label: `${item.code} — ${item.name}`,
          badge: item.symbol,
          subtitle: `1 USD = ${formatRateValue(getRateFor(item.code), item.code)} ${item.code}`,
          keywords: [item.code, item.name, item.symbol],
        }))
      ),
    [getRateFor]
  );

  const currentRate = getRateFor(currency);
  const formattedLastUpdated = useMemo(() => {
    if (!lastUpdated) return '—';
    return new Intl.DateTimeFormat(locale === 'es' ? 'es-ES' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(lastUpdated));
  }, [lastUpdated, locale]);

  return (
    <motion.div
      variants={CONTAINER_VARIANTS}
      initial="hidden"
      animate="visible"
      className="space-y-6"
    >
      {/* Universal Page Header Standard */}
      <motion.section
        variants={CARD_VARIANTS}
        className="glass-card relative z-30 p-6 sm:p-7 rounded-3xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {t('settings.title')}
          </h1>
          <p className="mt-1 text-sm text-[#B8B8BE]">{t('settings.subtitle')}</p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={triggerTourReplay}
            className="w-full sm:w-auto inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 text-sm font-medium text-white hover:bg-white/[0.1] active:scale-[0.98] transition-colors duration-150 whitespace-nowrap"
          >
            <Compass className="text-dynamic-accent h-4 w-4 shrink-0" />
            <span>{t('settings.replayTour')}</span>
          </button>

          <button
            type="button"
            onClick={exportUserBackup}
            className="w-full sm:w-auto inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 text-sm font-medium text-white hover:bg-white/[0.1] active:scale-[0.98] transition-colors duration-150 whitespace-nowrap"
          >
            <Download className="text-dynamic-accent h-4 w-4 shrink-0" />
            <span>{t('accounts.export')}</span>
          </button>
        </div>
      </motion.section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Theme Accent Card */}
        <motion.section
          variants={CARD_VARIANTS}
          className="glass-card relative z-30 p-6 sm:p-7 space-y-5"
        >
          <div className="flex items-start gap-3.5">
            <div className="bg-dynamic-accent-soft border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border">
              <Palette className="text-dynamic-accent h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                {t('settings.themeTitle')}
              </h2>
              <p className="mt-1 text-sm text-[#B8B8BE] leading-relaxed">
                {t('settings.themeSubtitle')}
              </p>
            </div>
          </div>

          {/* Preset Swatches & Glass Color Picker */}
          <div className="flex flex-wrap items-center gap-3">
            {presets.map((preset) => {
              const isSelected = accentColor.toLowerCase() === preset.hex.toLowerCase();
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setAccentColor(preset.hex)}
                  title={preset.name}
                  aria-label={preset.name}
                  aria-pressed={isSelected}
                  className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-shadow duration-150 ${
                    isSelected
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#2A2A2D]'
                      : 'hover:ring-2 hover:ring-white/40'
                  }`}
                  style={{ backgroundColor: preset.hex }}
                >
                  {isSelected && (
                    <Check
                      className="relative z-10 h-4 w-4 stroke-[2.5]"
                      style={{ color: getSwatchCheckColor(preset.hex) }}
                    />
                  )}
                </button>
              );
            })}

            <GlassColorPicker
              value={accentColor}
              onChange={setAccentColor}
              label={t('settings.customHex')}
            />
          </div>
        </motion.section>

        {/* Language (i18n) Card */}
        <motion.section
          variants={CARD_VARIANTS}
          className="glass-card relative z-10 p-6 sm:p-7 space-y-5 flex flex-col justify-between"
        >
          <div className="flex items-start gap-3.5">
            <div className="bg-dynamic-accent-soft border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border">
              <Globe className="text-dynamic-accent h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                {t('settings.languageTitle')}
              </h2>
              <p className="mt-1 text-sm text-[#B8B8BE] leading-relaxed">
                {t('settings.languageSubtitle')}
              </p>
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label={t('settings.languageTitle')}
            className="relative grid grid-cols-2 p-1 rounded-2xl bg-black/30 border border-white/[0.06]"
          >
            {([
              { code: 'en', label: 'English (EN)' },
              { code: 'es', label: 'Español (ES)' },
            ] as { code: Locale; label: string }[]).map((option) => {
              const active = locale === option.code;
              return (
                <button
                  key={option.code}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setLocale(option.code)}
                  className={`relative z-10 py-2.5 text-sm font-medium rounded-xl transition-colors duration-200 ${
                    active ? 'text-white' : 'text-[#B8B8BE] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="settings-lang-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-[#333333]/85 border border-white/[0.1]"
                    />
                  )}
                  <span className="relative z-10">{option.label}</span>
                </button>
              );
            })}
          </div>
        </motion.section>

        {/* Global Currency Card */}
        <motion.section
          variants={CARD_VARIANTS}
          className="glass-card relative z-20 p-6 sm:p-7 space-y-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                {t('settings.currencyTitle')}
              </h2>
              <p className="mt-1 text-sm text-[#B8B8BE] leading-relaxed">
                {t('settings.currencySubtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshRates()}
              disabled={isRefreshing}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-[13px] font-medium text-white hover:bg-white/[0.08] active:scale-[0.98] transition-all disabled:opacity-50"
            >
              <RefreshCw
                className={`text-dynamic-accent h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              />
              <span>{isRefreshing ? t('settings.syncingRates') : t('settings.syncRates')}</span>
            </button>
          </div>

          {/* Spotlight Modal Trigger */}
          <button
            type="button"
            onClick={() => setCurrencyModalOpen(true)}
            className="w-full flex items-center justify-between rounded-xl bg-black/25 border border-white/[0.08] px-4 py-3 text-sm text-white hover:border-white/[0.18] active:scale-[0.995] transition-all"
          >
            <span className="flex items-center gap-2.5">
              <span className="text-dynamic-accent font-display font-semibold tabular-nums">
                {selectedMeta.code}
              </span>
              <span className="text-[#B8B8BE]">—</span>
              <span>{selectedMeta.name}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-[#B8B8BE]" />
          </button>

          {/* Live Rate & Sync Timestamp */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.06] bg-black/20 px-4 py-3 text-[13px]">
            <div className="flex items-center gap-2">
              <span className="text-[#B8B8BE]">{t('settings.exchangeRateLabel')}:</span>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={`${currency}-${currentRate}`}
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={{ duration: 0.16 }}
                  className="font-display font-semibold text-white tabular-nums"
                >
                  1 USD = {formatRateValue(currentRate, currency)}{' '}
                  <span className="text-dynamic-accent">{currency}</span>
                </motion.span>
              </AnimatePresence>
            </div>
            <div className="text-[#B8B8BE]">
              {t('settings.lastUpdated')}:{' '}
              <span className="text-white/90 tabular-nums">{formattedLastUpdated}</span>
            </div>
          </div>

          {rateError && <p className="text-[13px] text-coral">{t('settings.ratesUnavailable')}</p>}
        </motion.section>

        {/* Account Info Card */}
        <motion.section
          variants={CARD_VARIANTS}
          className="glass-card relative z-10 p-6 sm:p-7 space-y-5"
        >
          <div className="flex items-start gap-3.5">
            <div className="bg-dynamic-accent-soft border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border">
              <User className="text-dynamic-accent h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                {t('settings.accountTitle')}
              </h2>
              <p className="mt-1 text-sm text-[#B8B8BE] leading-relaxed">
                {t('settings.accountSubtitle')}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl border border-white/[0.06] bg-black/20 px-4 py-3">
              <p className="text-[13px] font-medium text-[#B8B8BE]">{t('settings.memberName')}</p>
              <p className="mt-0.5 text-sm font-medium text-white">{user?.fullName}</p>
            </div>
            <div className="rounded-2xl border border-white/[0.06] bg-black/20 px-4 py-3">
              <p className="text-[13px] font-medium text-[#B8B8BE]">{t('settings.memberEmail')}</p>
              <p className="mt-0.5 text-sm font-medium text-white">{user?.email}</p>
            </div>
            <div className="rounded-2xl border border-white/[0.06] bg-black/20 px-4 py-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-[#B8B8BE]">{t('auth.usernameLabel')}</p>
                <span className="text-[11px] font-mono text-[#8E8E93]">@{currentUsername}</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={usernameInput}
                  onChange={(e) => {
                    setUsernameInput(e.target.value);
                    setUsernameFeedback(null);
                  }}
                  placeholder={t('auth.usernamePlaceholder')}
                  className="focus-dynamic-accent flex-1 h-11 rounded-xl bg-black/30 border border-white/[0.08] px-3.5 text-base sm:text-sm text-white placeholder:text-white/30 outline-none"
                />
                <button
                  type="button"
                  disabled={
                    isSavingUsername ||
                    normalizeUsername(usernameInput) === normalizeUsername(currentUsername) ||
                    usernameStatus === 'taken' ||
                    usernameStatus === 'invalid' ||
                    usernameStatus === 'checking'
                  }
                  onClick={() => void handleSaveUsername()}
                  style={{ color: 'var(--accent-foreground)' }}
                  className="bg-dynamic-accent h-11 shrink-0 rounded-xl px-4 text-xs font-semibold hover:opacity-90 active:scale-[0.98] transition-opacity disabled:opacity-40 whitespace-nowrap"
                >
                  {isSavingUsername ? t('admin.saving') : t('settings.saveUsername')}
                </button>
              </div>
              <p className="text-[11px] text-[#8E8E93]">{t('settings.usernameHint')}</p>
              {usernameStatus !== 'idle' && (
                <p
                  className={`text-[11px] font-medium ${
                    usernameStatus === 'available'
                      ? 'text-[#97f2cc]'
                      : usernameStatus === 'taken' || usernameStatus === 'invalid'
                        ? 'text-coral'
                        : 'text-[#A3A3A3]'
                  }`}
                >
                  {usernameStatus === 'checking'
                    ? t('auth.usernameChecking')
                    : usernameStatus === 'available'
                      ? t('auth.usernameAvailable')
                      : usernameStatus === 'taken'
                        ? t('auth.errorUsernameTaken')
                        : t('auth.errorInvalidUsername')}
                </p>
              )}
              {usernameFeedback && (
                <p
                  className={`text-[12px] font-medium ${
                    usernameFeedback.type === 'success' ? 'text-[#97f2cc]' : 'text-coral'
                  }`}
                >
                  {usernameFeedback.message}
                </p>
              )}
            </div>
          </div>
        </motion.section>

        {/* Data & Backup Card */}
        <motion.section
          data-tour="settings-backup"
          variants={CARD_VARIANTS}
          className="glass-card relative z-10 p-6 sm:p-7 space-y-5 lg:col-span-2"
        >
          <div className="flex items-start gap-3.5">
            <div className="bg-dynamic-accent-soft border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border">
              <Archive className="text-dynamic-accent h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                {t('settings.backupTitle')}
              </h2>
              <p className="mt-1 text-sm text-[#B8B8BE] leading-relaxed">
                {t('settings.backupSubtitle')}
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleBackupFileSelected(e)}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                exportUserBackup();
                setBackupStatus({ type: 'success', message: t('settings.backupDownloaded') });
              }}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white hover:bg-white/[0.08] active:scale-[0.98] transition-all"
            >
              <Download className="text-dynamic-accent h-4 w-4 shrink-0" />
              <span>{t('settings.backupDownload')}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white hover:bg-white/[0.08] active:scale-[0.98] transition-all"
            >
              <Upload className="text-dynamic-accent h-4 w-4 shrink-0" />
              <span>{t('settings.backupRestore')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setClearConfirmText('');
                setClearModalOpen(true);
              }}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-coral/25 bg-coral/10 px-4 text-sm font-medium text-coral hover:bg-coral/15 active:scale-[0.98] transition-all sm:ml-auto"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span>{t('settings.backupClear')}</span>
            </button>
          </div>

          <AnimatePresence>
            {backupStatus && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                  backupStatus.type === 'success'
                    ? 'border-dynamic-accent bg-dynamic-accent-soft text-white'
                    : 'border-coral/30 bg-coral/10 text-coral'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {backupStatus.type === 'success' ? (
                    <Check className="text-dynamic-accent h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-coral" />
                  )}
                  <span className="truncate">{backupStatus.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBackupStatus(null)}
                  aria-label="Dismiss"
                  className="shrink-0 text-[#B8B8BE] hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        {/* Current Plan & Usage Card */}
        <motion.section
          variants={CARD_VARIANTS}
          className="glass-card relative z-10 p-6 sm:p-7 lg:col-span-2 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="bg-dynamic-accent-soft border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border">
                <Crown className="text-dynamic-accent h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-lg font-semibold text-white">
                    {t('billing.currentPlanTitle')}
                  </h2>
                  <span className="rounded-full border border-dynamic-accent bg-dynamic-accent-subtle px-2.5 py-0.5 text-xs font-semibold text-dynamic-accent">
                    {isLifetime ? t('billing.proLifetimeVip') : t(`billing.plan.${tier}` as const)}
                  </span>
                  {!isLifetime && status === 'trialing' && trialEndsAt && (
                    <span className="rounded-full border border-white/[0.12] bg-white/[0.06] px-2.5 py-0.5 text-xs font-medium text-white tabular-nums">
                      {t('billing.trialDaysLeft').replace(
                        '{n}',
                        String(
                          Math.max(
                            1,
                            Math.ceil((Date.parse(trialEndsAt) - Date.now()) / 86400000)
                          )
                        )
                      )}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-[#B8B8BE] leading-relaxed">
                  {t('billing.currentPlanSubtitle')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {tier !== 'free' && hasPaddleCustomer && (
                <button
                  type="button"
                  disabled={subActionBusy}
                  onClick={async () => {
                    setSubActionError(null);
                    setSubActionBusy(true);
                    const res = await openBillingPortal();
                    setSubActionBusy(false);
                    if (!res.ok && res.error) setSubActionError(res.error);
                  }}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 text-sm font-medium text-white hover:bg-white/[0.12] active:scale-[0.98] transition-all disabled:opacity-40"
                >
                  <span>{t('billing.managePaymentInvoices')}</span>
                </button>
              )}

              {tier !== 'free' && hasPaddleSubscription && !cancelAtPeriodEnd && (
                <button
                  type="button"
                  disabled={subActionBusy}
                  onClick={() => {
                    setSubActionError(null);
                    setCancelSubModalOpen(true);
                  }}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-coral/30 bg-coral/10 px-4 text-sm font-medium text-coral hover:bg-coral/15 active:scale-[0.98] transition-all disabled:opacity-40"
                >
                  <span>{t('billing.cancelSubscription')}</span>
                </button>
              )}

              {!isLifetime && (
                <button
                  type="button"
                  onClick={() => openUpgradeModal()}
                  style={tier === 'pro' ? undefined : { color: 'var(--accent-foreground)' }}
                  className={`inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold active:scale-[0.98] transition-all ${
                    tier === 'pro'
                      ? 'border border-white/[0.12] bg-white/[0.06] text-white hover:bg-white/[0.12]'
                      : 'bg-dynamic-accent hover:opacity-90'
                  }`}
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>{tier === 'pro' ? t('billing.managePlan') : t('billing.upgradeCta')}</span>
                </button>
              )}
            </div>
          </div>

          {cancelAtPeriodEnd && (
            <div className="rounded-2xl border border-amber-400/35 bg-amber-400/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-amber-100">
                <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  {t('billing.cancelsOnBanner')
                    .replace(
                      '{date}',
                      new Date(currentPeriodEnd || trialEndsAt || Date.now()).toLocaleDateString(
                        locale === 'es' ? 'es-ES' : 'en-US',
                        { year: 'numeric', month: 'short', day: 'numeric' }
                      )
                    )
                    .replace('{plan}', t(`billing.plan.${tier}` as const))}
                </span>
              </div>
              <button
                type="button"
                disabled={subActionBusy}
                onClick={async () => {
                  setSubActionError(null);
                  setSubActionNotice(null);
                  setSubActionBusy(true);
                  const res = await resumeSubscription();
                  setSubActionBusy(false);
                  if (res.ok) {
                    setSubActionNotice(t('billing.resumedNotice'));
                  } else if (res.error) {
                    setSubActionError(res.error);
                  }
                }}
                style={{ color: 'var(--accent-foreground)' }}
                className="bg-dynamic-accent h-10 shrink-0 rounded-xl px-4 text-xs font-semibold hover:opacity-90 active:scale-95 transition-all disabled:opacity-40"
              >
                {t('billing.resumeSubscription')}
              </button>
            </div>
          )}

          {subActionNotice && (
            <div className="rounded-2xl border border-dynamic-accent bg-dynamic-accent-soft px-4 py-2.5 text-xs text-white">
              {subActionNotice}
            </div>
          )}

          {subActionError && (
            <div className="rounded-2xl border border-coral/30 bg-coral/10 px-4 py-2.5 text-xs text-coral">
              {subActionError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: t('nav.accounts'), used: usage.accounts, max: limits.maxAccounts },
              {
                label: t('billing.usageMonthlyTx'),
                used: usage.monthlyTransactions,
                max: limits.maxMonthlyTransactions,
              },
              { label: t('budgets.expenseTab'), used: usage.budgets, max: limits.maxBudgets },
              { label: t('budgets.incomeTab'), used: usage.goals, max: limits.maxGoals },
              { label: t('billing.usageAi'), used: usage.aiQuestions, max: limits.maxAiQuestionsPerMonth },
            ].map((meter) => {
              const isUnlimited = !Number.isFinite(meter.max);
              const pct = isUnlimited ? 0 : Math.min(100, Math.round((meter.used / Math.max(1, meter.max)) * 100));
              const isNear = !isUnlimited && pct >= 85;
              return (
                <div
                  key={meter.label}
                  className="rounded-2xl border border-white/[0.08] bg-black/25 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-[#B8B8BE]">{meter.label}</span>
                    <span className="font-display font-semibold text-white tabular-nums shrink-0">
                      {meter.used} / {isUnlimited ? '∞' : meter.max}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isNear ? 'bg-coral' : 'bg-dynamic-accent'
                      }`}
                      style={{ width: isUnlimited ? '100%' : `${pct}%`, opacity: isUnlimited ? 0.35 : 1 }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </motion.section>

        {/* Active Devices & Session Management Card */}
        {isSupabaseConfigured && (
          <motion.section
            data-tour="settings-devices"
            variants={CARD_VARIANTS}
            className="glass-card relative z-10 p-6 sm:p-7 lg:col-span-2 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="bg-dynamic-accent-soft border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border">
                  <Smartphone className="text-dynamic-accent h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-lg font-semibold text-white">
                      {t('devices.title')}
                    </h2>
                    <span className="rounded-full border border-dynamic-accent bg-dynamic-accent-subtle px-2.5 py-0.5 text-xs font-semibold text-dynamic-accent tabular-nums">
                      {deviceSessions.length} / {limits.maxDevices}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[#B8B8BE] leading-relaxed">
                    {t('devices.subtitle')}
                  </p>
                </div>
              </div>

              {deviceSessions.filter((s) => s.device_id !== activeDeviceId).length > 0 && (
                <button
                  type="button"
                  disabled={revokingOthers || Boolean(revokingDeviceId)}
                  onClick={async () => {
                    setRevokingOthers(true);
                    try {
                      await revokeOtherDevices();
                      const updated = await refreshActiveDevices();
                      setDeviceSessions(updated);
                    } finally {
                      setRevokingOthers(false);
                    }
                  }}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-coral/30 bg-coral/10 px-4 text-sm font-medium text-coral hover:bg-coral/15 active:scale-[0.98] transition-all disabled:opacity-40"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>
                    {revokingOthers ? t('devices.signingOut') : t('devices.signOutAllOthers')}
                  </span>
                </button>
              )}
            </div>

            {devicesLoading && deviceSessions.length === 0 ? (
              <div className="flex items-center gap-2.5 py-4 text-sm text-[#B8B8BE]">
                <RefreshCw className="h-4 w-4 text-dynamic-accent animate-spin" />
                <span>{t('devices.loading')}</span>
              </div>
            ) : deviceSessions.length === 0 ? (
              <p className="text-sm text-[#B8B8BE] py-2">{t('devices.empty')}</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {deviceSessions.map((session) => {
                  const isCurrent = session.device_id === activeDeviceId;
                  const isBusy = revokingDeviceId === session.device_id;
                  const Icon =
                    session.device_type === 'mobile'
                      ? Smartphone
                      : session.device_type === 'tablet'
                        ? Tablet
                        : Monitor;

                  return (
                    <div
                      key={session.device_id}
                      className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 ${
                        isCurrent
                          ? 'border-dynamic-accent bg-dynamic-accent-subtle'
                          : 'border-white/[0.08] bg-black/25'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="bg-dynamic-accent-soft border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border">
                          <Icon className="h-5 w-5 text-dynamic-accent" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold text-white">
                              {session.os} · {session.browser}
                            </p>
                            {isCurrent && (
                              <span className="rounded-full border border-dynamic-accent bg-dynamic-accent-soft px-2 py-0.5 text-[11px] font-semibold text-dynamic-accent">
                                {t('devices.thisDevice')}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-[#B8B8BE]">
                            {isCurrent
                              ? t('devices.activeNow')
                              : formatRelativeActive(session.last_active_at, t)}
                          </p>
                        </div>
                      </div>

                      {!isCurrent && (
                        <button
                          type="button"
                          disabled={Boolean(revokingDeviceId) || revokingOthers}
                          onClick={async () => {
                            setRevokingDeviceId(session.device_id);
                            try {
                              await revokeDevice(session.device_id);
                              setDeviceSessions((prev) =>
                                prev.filter((item) => item.device_id !== session.device_id)
                              );
                            } finally {
                              setRevokingDeviceId(null);
                            }
                          }}
                          className="h-10 shrink-0 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-[#E5E5EA] hover:border-coral/35 hover:bg-coral/15 hover:text-coral active:scale-95 transition-all disabled:opacity-40"
                        >
                          {isBusy ? t('devices.signingOut') : t('devices.signOutDevice')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </motion.section>
        )}

        {/* Danger Zone Card */}
        <motion.section
          variants={CARD_VARIANTS}
          className="glass-card relative z-10 p-6 sm:p-7 border-coral/20 lg:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-coral/30 bg-coral/10">
              <AlertTriangle className="h-5 w-5 text-coral" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                {t('settings.dangerZoneTitle')}
              </h2>
              <p className="mt-1 text-sm text-[#B8B8BE] leading-relaxed">
                {t('settings.dangerZoneSubtitle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setDeleteConfirmText('');
              setDeleteModalOpen(true);
            }}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-coral/30 bg-coral/10 px-4 text-sm font-medium text-coral hover:bg-coral/15 active:scale-[0.98] transition-all"
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            <span>{t('settings.deleteAccount')}</span>
          </button>
        </motion.section>
      </div>

      {/* Spotlight Currency Selector Modal */}
      {/* Legal & Compliance Links */}
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-2 pb-4 text-xs text-[#A3A3A3]">
        <a
          href="/terms"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            navigateToPath('/terms');
          }}
          className="hover:text-white transition-colors"
        >
          {t('legal.terms')}
        </a>
        <a
          href="/privacy"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            navigateToPath('/privacy');
          }}
          className="hover:text-white transition-colors"
        >
          {t('legal.privacy')}
        </a>
        <a
          href="/refund"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            navigateToPath('/refund');
          }}
          className="hover:text-white transition-colors"
        >
          {t('legal.refund')}
        </a>
      </div>

      <GlassSelectModal
        isOpen={currencyModalOpen}
        title={t('settings.currencyTitle')}
        subtitle={t('settings.currencySubtitle')}
        value={currency}
        options={currencyOptions}
        searchable
        searchPlaceholder={t('settings.searchCurrency')}
        emptyText={t('settings.noCurrencyMatch')}
        onSelect={setCurrency}
        onClose={() => setCurrencyModalOpen(false)}
      />

      {/* Confirmation Modals (Portaled to document.body) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <>

      {/* Delete Account Confirmation Modal */}
      <AnimatePresence>
        {deleteModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setDeleteModalOpen(false)}
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-md"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-account-title"
              initial={{ opacity: 0, scale: 0.96, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 24 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-card w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-6 pt-3 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-7 space-y-5"
            >
              <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-coral/30 bg-coral/10">
                  <AlertTriangle className="h-5 w-5 text-coral" />
                </div>
                <div>
                  <h3 id="delete-account-title" className="font-display text-lg font-semibold text-white">
                    {t('settings.deleteModalTitle')}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#B8B8BE]">
                    {t('settings.deleteModalWarning')}
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="delete-confirm-input"
                  className="block text-[13px] font-medium text-[#B8B8BE] mb-1.5"
                >
                  {t('settings.deleteConfirmLabel')}
                </label>
                <input
                  id="delete-confirm-input"
                  type="text"
                  autoComplete="off"
                  autoFocus
                  placeholder={t('settings.deleteConfirmPlaceholder')}
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  className="w-full rounded-xl bg-black/30 border border-white/[0.1] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-white/25 outline-none transition-colors focus:border-coral/50 focus:ring-1 focus:ring-coral/30"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(false)}
                  className="h-11 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white hover:bg-white/[0.08] active:scale-[0.98] transition-all"
                >
                  {t('settings.cancel')}
                </button>
                <button
                  type="button"
                  disabled={deleteConfirmText !== 'DELETE'}
                  onClick={() => {
                    setDeleteModalOpen(false);
                    deleteAccount();
                  }}
                  className="h-11 rounded-xl bg-coral px-4 text-sm font-semibold text-[#1A1A1C] transition-all hover:bg-coral/90 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none"
                >
                  {t('settings.confirmDelete')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Restore Backup Confirmation Modal */}
      <AnimatePresence>
        {pendingBackupFile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => !isImporting && setPendingBackupFile(null)}
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-md"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="restore-backup-title"
              initial={{ opacity: 0, scale: 0.96, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 24 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-card w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-6 pt-3 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-7 space-y-5"
            >
              <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />
              <div className="flex items-start gap-3.5">
                <div className="bg-dynamic-accent-soft border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border">
                  <Upload className="text-dynamic-accent h-5 w-5" />
                </div>
                <div>
                  <h3 id="restore-backup-title" className="font-display text-lg font-semibold text-white">
                    {t('settings.restoreModalTitle')}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#B8B8BE]">
                    {t('settings.restoreModalWarning')}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-black/25 px-4 py-3">
                <p className="text-[13px] font-medium text-[#B8B8BE]">
                  {t('settings.restoreFileLabel')}
                </p>
                <p className="mt-0.5 truncate text-sm font-medium text-white">
                  {pendingBackupFile.name}
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => setPendingBackupFile(null)}
                  className="h-11 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white hover:bg-white/[0.08] active:scale-[0.98] transition-all disabled:opacity-40"
                >
                  {t('settings.cancel')}
                </button>
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => void handleConfirmRestore()}
                  className="bg-dynamic-accent h-11 rounded-xl px-4 text-sm font-semibold text-[#1A1A1C] transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-40"
                >
                  {t('settings.confirmRestore')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clear Financial Data Confirmation Modal */}
      <AnimatePresence>
        {clearModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setClearModalOpen(false)}
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-md"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="clear-data-title"
              initial={{ opacity: 0, scale: 0.96, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 24 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-card w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-6 pt-3 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-7 space-y-5"
            >
              <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-coral/30 bg-coral/10">
                  <RotateCcw className="h-5 w-5 text-coral" />
                </div>
                <div>
                  <h3 id="clear-data-title" className="font-display text-lg font-semibold text-white">
                    {t('settings.clearModalTitle')}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#B8B8BE]">
                    {t('settings.clearModalWarning')}
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="clear-confirm-input"
                  className="block text-[13px] font-medium text-[#B8B8BE] mb-1.5"
                >
                  {t('settings.clearConfirmLabel')}
                </label>
                <input
                  id="clear-confirm-input"
                  type="text"
                  autoComplete="off"
                  autoFocus
                  placeholder={t('settings.clearConfirmPlaceholder')}
                  value={clearConfirmText}
                  onChange={(e) => setClearConfirmText(e.target.value)}
                  className="w-full h-11 rounded-xl bg-black/30 border border-white/[0.1] px-3.5 text-base sm:text-sm text-white placeholder:text-white/25 outline-none transition-colors focus:border-coral/50 focus:ring-1 focus:ring-coral/30"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setClearModalOpen(false)}
                  className="h-11 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white hover:bg-white/[0.08] active:scale-[0.98] transition-all"
                >
                  {t('settings.cancel')}
                </button>
                <button
                  type="button"
                  disabled={clearConfirmText !== expectedClearWord}
                  onClick={() => {
                    setClearModalOpen(false);
                    resetFinancialData();
                    setBackupStatus({ type: 'success', message: t('settings.backupCleared') });
                  }}
                  className="h-11 rounded-xl bg-coral px-4 text-sm font-semibold text-[#1A1A1C] transition-all hover:bg-coral/90 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none"
                >
                  {t('settings.confirmClear')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cancel Subscription Confirmation Modal */}
      <AnimatePresence>
        {cancelSubModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => !subActionBusy && setCancelSubModalOpen(false)}
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-md"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="cancel-sub-title"
              initial={{ opacity: 0, scale: 0.96, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 24 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-card w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-6 pt-3 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-7 space-y-5"
            >
              <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/10">
                  <AlertTriangle className="h-5 w-5 text-amber-300" />
                </div>
                <div>
                  <h3 id="cancel-sub-title" className="font-display text-lg font-semibold text-white">
                    {t('billing.cancelModalTitle').replace(
                      '{plan}',
                      t(`billing.plan.${tier}` as const)
                    )}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#B8B8BE]">
                    {t('billing.cancelModalKeepUntil')
                      .replace('{plan}', t(`billing.plan.${tier}` as const))
                      .replace(
                        '{date}',
                        new Date(currentPeriodEnd || trialEndsAt || Date.now()).toLocaleDateString(
                          locale === 'es' ? 'es-ES' : 'en-US',
                          { year: 'numeric', month: 'long', day: 'numeric' }
                        )
                      )}
                  </p>
                </div>
              </div>

              {(() => {
                const freeLimits = getPlanLimits('free');
                const impact = [
                  { label: t('nav.accounts'), current: usage.accounts, max: freeLimits.maxAccounts },
                  {
                    label: t('budgets.expenseTab'),
                    current: usage.budgets,
                    max: freeLimits.maxBudgets,
                  },
                  { label: t('budgets.incomeTab'), current: usage.goals, max: freeLimits.maxGoals },
                  {
                    label: t('nav.subscriptions'),
                    current: usage.recurring,
                    max: freeLimits.maxRecurring,
                  },
                  { label: t('nav.loans'), current: usage.loans, max: freeLimits.maxLoans },
                ].filter((row) => Number.isFinite(row.max) && row.current > row.max);

                if (impact.length === 0) return null;
                return (
                  <div className="space-y-2">
                    {impact.map((row) => (
                      <div
                        key={row.label}
                        className="rounded-2xl border border-white/[0.08] bg-black/30 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums"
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
                );
              })()}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  disabled={subActionBusy}
                  onClick={() => setCancelSubModalOpen(false)}
                  className="h-11 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-white hover:bg-white/[0.08] active:scale-[0.98] transition-all"
                >
                  {t('billing.keepCurrentPlan')}
                </button>
                <button
                  type="button"
                  disabled={subActionBusy}
                  onClick={async () => {
                    setSubActionError(null);
                    setSubActionNotice(null);
                    setSubActionBusy(true);
                    const res = await cancelSubscription();
                    setSubActionBusy(false);
                    setCancelSubModalOpen(false);
                    if (res.ok) {
                      setSubActionNotice(t('billing.cancelScheduledNotice'));
                    } else if (res.error) {
                      setSubActionError(res.error);
                    }
                  }}
                  className="h-11 rounded-xl border border-coral/35 bg-coral/15 px-4 text-sm font-semibold text-coral hover:bg-coral/25 active:scale-[0.98] transition-all disabled:opacity-40"
                >
                  {t('billing.cancelModalConfirm')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
          </>,
          document.body
        )}
    </motion.div>
  );
}

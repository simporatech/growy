import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Locale, useLanguage } from '../../i18n/LanguageContext';
import { TranslationKey } from '../../i18n/locales/en';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { navigateToPath } from '../../utils/legalRoute';
import {
  isValidEmailFormat,
  isValidLoginIdentifier,
  isValidStandardUsername,
  normalizeUsername,
} from '../../utils/username';

type AuthMode = 'signin' | 'signup';
type RecoveryStep = 'request' | 'verify' | 'new_password';

const CARD_LAYOUT_SPRING = {
  type: 'spring' as const,
  stiffness: 350,
  damping: 32,
  mass: 0.9,
};

const PILL_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
};

const KNOWN_ERROR_KEYS = new Set<string>([
  'auth.errorAccountNotFound',
  'auth.errorWrongPassword',
  'auth.errorInvalidCredentials',
  'auth.errorEmailNotConfirmed',
  'auth.errorPasswordLength',
  'auth.errorAccountExists',
  'auth.errorUsernameTaken',
  'auth.errorInvalidUsername',
  'auth.errorGeneric',
]);

export function AuthScreen() {
  const {
    signIn,
    createAccount,
    verifySignupOtp,
    resendSignupOtp,
    isPasswordRecovery,
    requestPasswordRecovery,
    verifyRecoveryOtp,
    completePasswordRecovery,
    cancelPasswordRecovery,
    remoteRevokedNotice,
    clearRemoteRevokedNotice,
  } = useAuth();
  const { locale, setLocale, t } = useLanguage();
  const [mode, setMode] = useState<AuthMode>('signin');

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  const [pendingOtpEmail, setPendingOtpEmail] = useState<string | null>(null);
  const [recoveryStep, setRecoveryStep] = useState<RecoveryStep | null>(null);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResendingOtp, setIsResendingOtp] = useState(false);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (isPasswordRecovery) {
      setPendingOtpEmail(null);
      setRecoveryStep('new_password');
      setError(null);
    }
  }, [isPasswordRecovery]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (pendingOtpEmail || recoveryStep === 'verify') {
      window.setTimeout(() => otpInputRefs.current[0]?.focus(), 120);
    }
  }, [pendingOtpEmail, recoveryStep]);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [logoSrc, setLogoSrc] = useState('/assets/brand/growy-logo.svg');

  const triggerError = (message: string) => {
    setNotice(null);
    setError(message);
    setShakeCount((c) => c + 1);
  };

  const switchMode = (nextMode: AuthMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setError(null);
    setNotice(null);
    clearRemoteRevokedNotice();
  };

  const validateForm = (): string | null => {
    const trimmedEmail = email.trim();
    const normUsername = normalizeUsername(username);
    if (mode === 'signin') {
      if (!isValidLoginIdentifier(normUsername)) {
        return t('auth.errorInvalidUsername');
      }
    } else {
      if (fullName.trim().length < 2) {
        return t('auth.errorNameLength');
      }
      if (!isValidStandardUsername(normUsername)) {
        return t('auth.errorInvalidUsername');
      }
      if (usernameStatus === 'taken') {
        return t('auth.errorUsernameTaken');
      }
      if (!isValidEmailFormat(trimmedEmail)) {
        return t('auth.errorInvalidEmail');
      }
    }
    if (pin.length < 6) {
      return t('auth.errorPasswordLength');
    }
    return null;
  };

  useEffect(() => {
    if (mode !== 'signup') {
      setUsernameStatus('idle');
      return;
    }
    const norm = normalizeUsername(username);
    if (!norm) {
      setUsernameStatus('idle');
      return;
    }
    if (!isValidStandardUsername(norm)) {
      setUsernameStatus('invalid');
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setUsernameStatus('available');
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
  }, [mode, username]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const validationError = validateForm();
    if (validationError) {
      triggerError(validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'signin') {
        await signIn(username, pin);
      } else {
        await createAccount({ fullName, username, email, pin, language: locale });
      }
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'auth.noticeConfirmEmail') {
          setError(null);
          setNotice(null);
          setOtpDigits(['', '', '', '', '', '']);
          setPendingOtpEmail(email.trim().toLowerCase());
          setResendCooldown(60);
        } else if (err.message === 'auth.errorEmailNotConfirmed') {
          const targetEmail = email.trim().toLowerCase();
          setError(null);
          setOtpDigits(['', '', '', '', '', '']);
          setPendingOtpEmail(targetEmail);
          setResendCooldown(60);
          setNotice(t('auth.otpResentNotice'));
          void resendSignupOtp(targetEmail).catch(() => {
            // Keep OTP screen open even if resend hits rate limit
          });
        } else if (KNOWN_ERROR_KEYS.has(err.message)) {
          triggerError(t(err.message as TranslationKey));
        } else if (err.message.trim()) {
          triggerError(err.message);
        } else {
          triggerError(t('auth.errorGeneric'));
        }
      } else {
        triggerError(t('auth.errorGeneric'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (codeOverride?: string) => {
    const activeEmail = recoveryStep === 'verify' ? recoveryEmail.trim().toLowerCase() : pendingOtpEmail;
    if (!activeEmail || isSubmitting) return;
    const code = (codeOverride ?? otpDigits.join('')).trim();
    if (code.length !== 6) {
      triggerError(t('auth.otpErrorLength'));
      return;
    }

    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      if (recoveryStep === 'verify') {
        await verifyRecoveryOtp(activeEmail, code);
        setOtpDigits(['', '', '', '', '', '']);
        setRecoveryStep('new_password');
      } else {
        await verifySignupOtp(activeEmail, code);
      }
    } catch (err) {
      if (err instanceof Error) {
        if (KNOWN_ERROR_KEYS.has(err.message)) {
          triggerError(t(err.message as TranslationKey));
        } else if (err.message.trim()) {
          triggerError(err.message);
        } else {
          triggerError(t('auth.otpErrorInvalid'));
        }
      } else {
        triggerError(t('auth.otpErrorInvalid'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    const activeEmail = recoveryStep === 'verify' ? recoveryEmail.trim().toLowerCase() : pendingOtpEmail;
    if (!activeEmail || resendCooldown > 0 || isResendingOtp) return;
    setError(null);
    setIsResendingOtp(true);
    try {
      if (recoveryStep === 'verify') {
        await requestPasswordRecovery(activeEmail);
        setNotice(t('auth.recoveryCodeSentNotice'));
      } else {
        await resendSignupOtp(activeEmail);
        setNotice(t('auth.otpResentNotice'));
      }
      setResendCooldown(60);
    } catch (err) {
      if (err instanceof Error && err.message.trim()) {
        triggerError(err.message);
      } else {
        triggerError(t('auth.errorGeneric'));
      }
    } finally {
      setIsResendingOtp(false);
    }
  };

  const handleOpenRecovery = () => {
    setError(null);
    setNotice(null);
    clearRemoteRevokedNotice();
    setRecoveryEmail(email.trim());
    setOtpDigits(['', '', '', '', '', '']);
    setNewPassword('');
    setConfirmPassword('');
    setRecoveryStep('request');
  };

  const handleBackToSignIn = () => {
    setPendingOtpEmail(null);
    setRecoveryStep(null);
    setOtpDigits(['', '', '', '', '', '']);
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
    setNotice(null);
    if (isPasswordRecovery) {
      void cancelPasswordRecovery();
    }
  };

  const handleRequestRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const trimmed = recoveryEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      triggerError(t('auth.errorInvalidEmail'));
      return;
    }

    setIsSubmitting(true);
    try {
      await requestPasswordRecovery(trimmed);
      setRecoveryEmail(trimmed);
      setOtpDigits(['', '', '', '', '', '']);
      setResendCooldown(60);
      setNotice(t('auth.recoveryCodeSentNotice'));
      setRecoveryStep('verify');
    } catch (err) {
      if (err instanceof Error && KNOWN_ERROR_KEYS.has(err.message)) {
        triggerError(t(err.message as TranslationKey));
      } else if (err instanceof Error && err.message.trim()) {
        triggerError(err.message);
      } else {
        triggerError(t('auth.errorGeneric'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword.length < 6) {
      triggerError(t('auth.errorPasswordLength'));
      return;
    }
    if (newPassword !== confirmPassword) {
      triggerError(t('auth.errorPasswordMismatch'));
      return;
    }

    setIsSubmitting(true);
    try {
      await completePasswordRecovery(newPassword);
    } catch (err) {
      if (err instanceof Error && KNOWN_ERROR_KEYS.has(err.message)) {
        triggerError(t(err.message as TranslationKey));
      } else if (err instanceof Error && err.message.trim()) {
        triggerError(err.message);
      } else {
        triggerError(t('auth.errorGeneric'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOtpChange = (index: number, rawVal: string) => {
    const digitsOnly = rawVal.replace(/\D/g, '');
    if (!digitsOnly) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    if (digitsOnly.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6; i++) {
        next[i] = digitsOnly[i] ?? '';
      }
      setOtpDigits(next);
      const focusIdx = Math.min(5, digitsOnly.length - 1);
      otpInputRefs.current[focusIdx]?.focus();
      if (digitsOnly.length >= 6) {
        void handleVerifyOtp(next.join(''));
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = digitsOnly;
    setOtpDigits(next);

    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
    const joined = next.join('');
    if (joined.length === 6 && next.every((d) => d !== '')) {
      void handleVerifyOtp(joined);
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      const next = [...otpDigits];
      next[index - 1] = '';
      setOtpDigits(next);
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    const focusIdx = Math.min(5, pasted.length - 1);
    otpInputRefs.current[focusIdx]?.focus();
    if (pasted.length === 6) {
      void handleVerifyOtp(pasted);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="ambient-bg relative min-h-screen w-full overflow-hidden flex flex-col items-center justify-between px-4 py-8 sm:py-12">
        {/* Ambient Aurora Orbs (exclusively --accent-color) */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
          <motion.div
            animate={{
              x: [0, 28, -18, 0],
              y: [0, -22, 14, 0],
              scale: [1, 1.08, 0.96, 1],
              opacity: [0.09, 0.12, 0.08, 0.09],
            }}
            transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
            className="bg-dynamic-accent absolute -top-32 -left-24 h-[460px] w-[560px] rounded-full blur-[120px]"
          />
          <motion.div
            animate={{
              x: [0, -24, 16, 0],
              y: [0, 18, -14, 0],
              scale: [1, 0.94, 1.06, 1],
              opacity: [0.06, 0.08, 0.05, 0.06],
            }}
            transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
            className="bg-dynamic-accent absolute -bottom-36 -right-24 h-[440px] w-[440px] rounded-full blur-[130px]"
          />
        </div>

        {/* Top-Right Language Switcher */}
        <div className="relative z-10 w-full max-w-[420px] flex justify-end mb-4 sm:mb-0 sm:fixed sm:top-6 sm:right-6 sm:w-auto">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center p-1 rounded-full bg-[#333333]/50 backdrop-blur-xl border border-white/[0.08]"
          >
            {(['en', 'es'] as Locale[]).map((code) => {
              const active = locale === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLocale(code)}
                  className={`relative px-3 py-1 text-xs font-medium uppercase tracking-wider rounded-full transition-colors duration-200 ${
                    active ? 'text-white' : 'text-[#A3A3A3] hover:text-white/80'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-lang-pill"
                      transition={PILL_SPRING}
                      className="absolute inset-0 rounded-full bg-white/[0.12] border border-white/[0.1]"
                    />
                  )}
                  <span className="relative z-10">{code}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Glass Card */}
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          className="relative z-10 w-full max-w-[420px] my-auto"
        >
          <motion.div
            key={shakeCount}
            animate={shakeCount > 0 ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
            transition={{ duration: 0.36, ease: 'easeOut' }}
          >
            <motion.div
              layout
              transition={CARD_LAYOUT_SPRING}
              className="glass-card p-7 sm:p-9 overflow-hidden"
            >
              {/* Brand Header */}
              <motion.div
                layout="position"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col items-center text-center mb-7"
              >
                <motion.img
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.03, type: 'spring', stiffness: 340, damping: 26 }}
                  src={logoSrc}
                  alt="Growy"
                  onError={() => setLogoSrc('/assets/brand/growy-logo.png')}
                  className="h-12 w-12 object-contain mb-4 select-none"
                />

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${recoveryStep ?? mode}-${locale}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                  >
                    <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-white">
                      {recoveryStep === 'new_password'
                        ? t('auth.resetNewPasswordTitle')
                        : recoveryStep
                          ? t('auth.recoveryTitle')
                          : mode === 'signin'
                            ? t('auth.signInTitle')
                            : t('auth.createAccountTitle')}
                    </h1>
                    <p className="mt-1.5 text-sm text-[#A3A3A3]">
                      {recoveryStep === 'new_password'
                        ? t('auth.resetNewPasswordSubtitle')
                        : recoveryStep === 'request'
                          ? t('auth.recoverySubtitle')
                          : recoveryStep === 'verify'
                            ? t('auth.recoveryOtpSubtitle').replace('{email}', recoveryEmail)
                            : mode === 'signin'
                              ? t('auth.signInSubtitle')
                              : t('auth.createAccountSubtitle')}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </motion.div>

              {/* Apple-style Segmented Pill Toggle with layoutId */}
              {!pendingOtpEmail && !recoveryStep && (
                <motion.div
                  layout="position"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  role="tablist"
                  aria-label="Authentication mode"
                  className="relative grid grid-cols-2 p-1 mb-6 rounded-2xl bg-black/30 border border-white/[0.06]"
                >
                  {(['signin', 'signup'] as const).map((tabMode) => {
                    const isActive = mode === tabMode;
                    return (
                      <button
                        key={tabMode}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => switchMode(tabMode)}
                        className={`relative z-10 py-2 text-sm font-medium rounded-xl transition-colors duration-200 ${
                          isActive ? 'text-white' : 'text-[#A3A3A3] hover:text-white/80'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="auth-mode-pill"
                            transition={PILL_SPRING}
                            className="absolute inset-0 rounded-xl bg-[#333333]/85 border border-white/[0.1]"
                          />
                        )}
                        <span className="relative z-10">
                          {tabMode === 'signin' ? t('auth.signInTab') : t('auth.createAccountTab')}
                        </span>
                      </button>
                    );
                  })}
                </motion.div>
              )}

              {/* Error / Confirmation / Remote Sign-Out Banner */}
              <AnimatePresence initial={false}>
                {(error || notice || remoteRevokedNotice) && (
                  <motion.div
                    layout
                    initial={{ opacity: 0, y: -6, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: 'auto' }}
                    exit={{ opacity: 0, y: -6, height: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="overflow-hidden"
                  >
                    {notice ? (
                      <div
                        role="status"
                        className="mb-5 flex items-start gap-2.5 rounded-2xl border border-dynamic-accent bg-dynamic-accent-subtle px-3.5 py-3 text-xs leading-relaxed text-dynamic-accent"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{notice}</span>
                      </div>
                    ) : (
                      <div
                        role="alert"
                        className="mb-5 flex items-start gap-2.5 rounded-2xl border border-coral/30 bg-coral/10 px-3.5 py-3 text-xs leading-relaxed text-coral"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{error || t('devices.remoteSignedOutNotice')}</span>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {pendingOtpEmail || recoveryStep === 'verify' ? (
                /* 6-Digit Email Verification Code View (Signup or Recovery) */
                <motion.form
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleVerifyOtp();
                  }}
                  className="space-y-5"
                >
                  <div className="flex flex-col items-center text-center space-y-2">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center"
                      style={{ backgroundColor: 'color-mix(in srgb, var(--accent-color) 14%, transparent)' }}
                    >
                      <ShieldCheck className="w-6 h-6" style={{ color: 'var(--accent-color)' }} />
                    </div>
                    <h2 className="text-lg font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {recoveryStep === 'verify' ? t('auth.recoveryOtpTitle') : t('auth.otpTitle')}
                    </h2>
                    <p className="text-sm text-[#86868B] dark:text-[#98989D] leading-relaxed">
                      {(recoveryStep === 'verify' ? t('auth.recoveryOtpSubtitle') : t('auth.otpSubtitle')).replace(
                        '{email}',
                        recoveryStep === 'verify' ? recoveryEmail : (pendingOtpEmail ?? '')
                      )}
                    </p>
                  </div>

                  {/* 6-Digit OTP Input Boxes */}
                  <div
                    className="grid grid-cols-6 gap-2 sm:gap-2.5"
                    onPaste={handleOtpPaste}
                  >
                    {otpDigits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => {
                          otpInputRefs.current[index] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={index === 0 ? 'one-time-code' : 'off'}
                        maxLength={6}
                        value={digit}
                        onChange={(e) => handleOtpChange(index, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(index, e)}
                        disabled={isSubmitting}
                        aria-label={`Verification digit ${index + 1}`}
                        className="h-12 w-full rounded-xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] text-center text-lg font-bold tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus-dynamic-accent transition-all disabled:opacity-50"
                      />
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || otpDigits.join('').length < 6}
                    className="bg-dynamic-accent w-full h-11 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 shadow-sm cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-color)', color: 'var(--accent-foreground, #1A1A1C)' }}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t('auth.otpVerifying')}</span>
                      </>
                    ) : (
                      <span>{t('auth.otpVerifyButton')}</span>
                    )}
                  </button>

                  <div className="flex items-center justify-between pt-1 text-xs font-medium">
                    <button
                      type="button"
                      onClick={handleBackToSignIn}
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-1.5 text-[#86868B] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors py-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{recoveryStep === 'verify' ? t('auth.backToSignIn') : t('auth.otpChangeEmail')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleResendOtp()}
                      disabled={resendCooldown > 0 || isResendingOtp || isSubmitting}
                      className="py-1.5 transition-opacity disabled:opacity-50 cursor-pointer tabular-nums font-semibold"
                      style={{ color: 'var(--accent-color)' }}
                    >
                      {resendCooldown > 0
                        ? t('auth.otpResendCountdown').replace('{s}', String(resendCooldown))
                        : t('auth.otpResendButton')}
                    </button>
                  </div>
                </motion.form>
              ) : recoveryStep === 'request' ? (
                /* Step 1: Request 6-Digit Recovery Code */
                <motion.form
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleRequestRecovery}
                  noValidate
                  className="space-y-4"
                >
                  <div>
                    <label htmlFor="growy-recovery-email" className="block text-xs font-medium text-[#A3A3A3] mb-1.5">
                      {t('auth.emailLabel')}
                    </label>
                    <div className="group relative">
                      <Mail className="group-focus-dynamic-accent pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A3A3A3] transition-colors duration-200" />
                      <input
                        id="growy-recovery-email"
                        type="email"
                        autoComplete="email"
                        placeholder={t('auth.emailPlaceholder')}
                        value={recoveryEmail}
                        onChange={(e) => setRecoveryEmail(e.target.value)}
                        className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-white/25 outline-none transition-all duration-200"
                      />
                    </div>
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      style={{ backgroundColor: 'var(--accent-color)', color: 'var(--accent-foreground, #1A1A1C)' }}
                      className="bg-dynamic-accent w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all hover:opacity-90 active:scale-[0.985] disabled:opacity-60 disabled:pointer-events-none"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{t('auth.sendingRecoveryCode')}</span>
                        </>
                      ) : (
                        <>
                          <span>{t('auth.sendRecoveryCodeButton')}</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={handleBackToSignIn}
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A3A3A3] hover:text-white transition-colors py-2 min-h-[44px] cursor-pointer disabled:opacity-50"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{t('auth.backToSignIn')}</span>
                    </button>
                  </div>
                </motion.form>
              ) : recoveryStep === 'new_password' ? (
                /* Step 3: Set New Password & Auto-Login */
                <motion.form
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleCompleteRecovery}
                  noValidate
                  className="space-y-4"
                >
                  <div>
                    <label htmlFor="growy-new-password" className="block text-xs font-medium text-[#A3A3A3] mb-1.5">
                      {t('auth.newPasswordLabel')}
                    </label>
                    <div className="group relative">
                      <Lock className="group-focus-dynamic-accent pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A3A3A3] transition-colors duration-200" />
                      <input
                        id="growy-new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="••••••••"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] pl-10 pr-10 py-2.5 text-base sm:text-sm text-white placeholder:text-white/25 outline-none transition-all duration-200"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A3A3A3] hover:text-white transition-colors p-1"
                      >
                        {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="growy-confirm-password" className="block text-xs font-medium text-[#A3A3A3] mb-1.5">
                      {t('auth.confirmPasswordLabel')}
                    </label>
                    <div className="group relative">
                      <Lock className="group-focus-dynamic-accent pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A3A3A3] transition-colors duration-200" />
                      <input
                        id="growy-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="••••••••"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] pl-10 pr-10 py-2.5 text-base sm:text-sm text-white placeholder:text-white/25 outline-none transition-all duration-200"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A3A3A3] hover:text-white transition-colors p-1"
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      style={{ backgroundColor: 'var(--accent-color)', color: 'var(--accent-foreground, #1A1A1C)' }}
                      className="bg-dynamic-accent w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all hover:opacity-90 active:scale-[0.985] disabled:opacity-60 disabled:pointer-events-none"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{t('auth.updatingPasswordButton')}</span>
                        </>
                      ) : (
                        <>
                          <span>{t('auth.updatePasswordButton')}</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={handleBackToSignIn}
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A3A3A3] hover:text-white transition-colors py-2 min-h-[44px] cursor-pointer disabled:opacity-50"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{t('auth.backToSignIn')}</span>
                    </button>
                  </div>
                </motion.form>
              ) : (
              /* Auth Form */
              <motion.form
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.14, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                onSubmit={handleSubmit}
                noValidate
                className="space-y-4"
              >
                <AnimatePresence initial={false}>
                  {mode === 'signup' && (
                    <motion.div
                      key="fullname-field"
                      initial={{ opacity: 0, height: 0, y: -8 }}
                      animate={{ opacity: 1, height: 'auto', y: 0 }}
                      exit={{ opacity: 0, height: 0, y: -8 }}
                      transition={CARD_LAYOUT_SPRING}
                      className="overflow-hidden"
                    >
                      <div className="pb-0.5">
                        <label
                          htmlFor="growy-fullname"
                          className="block text-xs font-medium text-[#A3A3A3] mb-1.5"
                        >
                          {t('auth.fullNameLabel')}
                        </label>
                        <div className="group relative">
                          <User className="group-focus-dynamic-accent pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A3A3A3] transition-colors duration-200" />
                          <input
                            id="growy-fullname"
                            type="text"
                            autoComplete="name"
                            placeholder={t('auth.fullNamePlaceholder')}
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-white/25 outline-none transition-all duration-200"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <motion.div layout="position">
                  <label htmlFor="growy-username" className="block text-xs font-medium text-[#A3A3A3] mb-1.5">
                    {t('auth.usernameLabel')}
                  </label>
                  <div className="group relative">
                    <AtSign className="group-focus-dynamic-accent pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A3A3A3] transition-colors duration-200" />
                    <input
                      id="growy-username"
                      type="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder={
                        mode === 'signin'
                          ? t('auth.usernameLoginPlaceholder')
                          : t('auth.usernamePlaceholder')
                      }
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-white/25 outline-none transition-all duration-200"
                    />
                  </div>
                  {mode === 'signup' && usernameStatus !== 'idle' && (
                    <p
                      className={`mt-1 text-[11px] font-medium ${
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
                </motion.div>

                <AnimatePresence initial={false}>
                  {mode === 'signup' && (
                    <motion.div
                      key="email-signup-field"
                      initial={{ opacity: 0, height: 0, y: -8 }}
                      animate={{ opacity: 1, height: 'auto', y: 0 }}
                      exit={{ opacity: 0, height: 0, y: -8 }}
                      transition={CARD_LAYOUT_SPRING}
                      className="overflow-hidden"
                    >
                      <div className="pb-0.5">
                        <label htmlFor="growy-email" className="block text-xs font-medium text-[#A3A3A3] mb-1.5">
                          {t('auth.emailLabel')}
                        </label>
                        <div className="group relative">
                          <Mail className="group-focus-dynamic-accent pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A3A3A3] transition-colors duration-200" />
                          <input
                            id="growy-email"
                            type="email"
                            autoComplete="email"
                            placeholder={t('auth.emailPlaceholder')}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-white/25 outline-none transition-all duration-200"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <motion.div layout="position">
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="growy-password" className="block text-xs font-medium text-[#A3A3A3]">
                      {t('auth.passwordLabel')}
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={handleOpenRecovery}
                        className="text-xs font-medium hover:underline transition-opacity cursor-pointer"
                        style={{ color: 'var(--accent-color)' }}
                      >
                        {t('auth.forgotPasswordLink')}
                      </button>
                    )}
                  </div>
                  <div className="group relative">
                    <Lock className="group-focus-dynamic-accent pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A3A3A3] transition-colors duration-200" />
                    <input
                      id="growy-password"
                      type={showPin ? 'text' : 'password'}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      placeholder="••••••••"
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      className="focus-dynamic-accent w-full rounded-xl bg-black/25 border border-white/[0.08] pl-10 pr-10 py-2.5 text-base sm:text-sm text-white placeholder:text-white/25 outline-none transition-all duration-200"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((prev) => !prev)}
                      aria-label={showPin ? t('auth.hidePassword') : t('auth.showPassword')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A3A3A3] hover:text-white transition-colors"
                    >
                      {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </motion.div>

                <motion.div layout="position" className="pt-1">
                  <motion.button
                    type="submit"
                    disabled={isSubmitting}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.985 }}
                    transition={{ type: 'spring', stiffness: 450, damping: 28 }}
                    style={{ backgroundColor: 'var(--accent-color)', color: 'var(--accent-foreground, #1A1A1C)' }}
                    className="bg-dynamic-accent w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors duration-150 hover:opacity-90 disabled:opacity-60 disabled:pointer-events-none"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      {isSubmitting ? (
                        <motion.span
                          key="loading"
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          transition={{ duration: 0.15 }}
                          className="inline-flex items-center gap-2"
                        >
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>
                            {mode === 'signin' ? t('auth.signingInButton') : t('auth.creatingAccountButton')}
                          </span>
                        </motion.span>
                      ) : (
                        <motion.span
                          key={`${mode}-${locale}`}
                          initial={{ opacity: 0, y: 3 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -3 }}
                          transition={{ duration: 0.15 }}
                          className="inline-flex items-center gap-2"
                        >
                          <span>
                            {mode === 'signin' ? t('auth.signInButton') : t('auth.createAccountButton')}
                          </span>
                          <ArrowRight className="h-4 w-4" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                </motion.div>
              </motion.form>
              )}
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Minimalist Footer */}
        <motion.footer
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25, duration: 0.4 }}
          className="relative z-10 mt-8 text-center space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[#A3A3A3]">
            <a
              href="/terms"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                navigateToPath('/terms');
              }}
              className="hover:text-white transition-colors py-1"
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
              className="hover:text-white transition-colors py-1"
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
              className="hover:text-white transition-colors py-1"
            >
              {t('legal.refund')}
            </a>
          </div>
          <p className="text-xs tracking-wide text-[#A3A3A3]/80">
            {t('brand.poweredBy')}{' '}
            <span className="font-display font-semibold tracking-wider text-white/90">
              SIMP<span style={{ color: 'var(--accent-color)' }}>O</span>RA
            </span>
          </p>
        </motion.footer>
      </div>
    </MotionConfig>
  );
}

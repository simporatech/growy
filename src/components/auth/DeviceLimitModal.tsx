import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Crown, LogOut, Monitor, ShieldAlert, Smartphone, Tablet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { UserDeviceSession } from '../../utils/deviceSession';

function DeviceTypeIcon({ type }: { type: UserDeviceSession['device_type'] }) {
  if (type === 'mobile') return <Smartphone className="h-5 w-5 text-dynamic-accent" />;
  if (type === 'tablet') return <Tablet className="h-5 w-5 text-dynamic-accent" />;
  return <Monitor className="h-5 w-5 text-dynamic-accent" />;
}

export function formatRelativeActive(
  iso: string,
  t: (key: 'devices.activeNow' | 'devices.minutesAgo' | 'devices.hoursAgo' | 'devices.daysAgo') => string
): string {
  const diffMs = Math.max(0, Date.now() - (Date.parse(iso) || Date.now()));
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return t('devices.activeNow');
  if (mins < 60) return t('devices.minutesAgo').replace('{n}', String(mins));
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('devices.hoursAgo').replace('{n}', String(hours));
  const days = Math.floor(hours / 24);
  return t('devices.daysAgo').replace('{n}', String(days));
}

export function DeviceLimitModal() {
  const {
    deviceLimitState,
    revokeBlockedDeviceAndContinue,
    autoDismissDeviceLimit,
    cancelDeviceLimit,
  } = useAuth();
  const {
    tier,
    status,
    isLifetime,
    isLoading: isLoadingSubscription,
    limits,
    openUpgradeModal,
  } = useSubscription();
  const { t } = useLanguage();
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [canceling, setCanceling] = useState(false);
  const [confirmDevice, setConfirmDevice] = useState<UserDeviceSession | null>(null);
  const [ackChecked, setAckChecked] = useState(false);

  useEffect(() => {
    setConfirmDevice(null);
    setAckChecked(false);
  }, [deviceLimitState]);

  useEffect(() => {
    if (!deviceLimitState || isLoadingSubscription) return;
    if (limits.maxDevices > deviceLimitState.sessions.length) {
      void autoDismissDeviceLimit();
    }
  }, [deviceLimitState, isLoadingSubscription, limits.maxDevices, autoDismissDeviceLimit]);

  if (typeof document === 'undefined') return null;

  const shouldShowModal =
    Boolean(deviceLimitState) &&
    !isLoadingSubscription &&
    Boolean(deviceLimitState && deviceLimitState.sessions.length >= limits.maxDevices);

  const isFreePlan = tier === 'free' && status !== 'trialing' && !isLifetime;

  const handleRevokeSession = async (deviceId: string) => {
    setBusyDeviceId(deviceId);
    try {
      await revokeBlockedDeviceAndContinue(deviceId);
    } finally {
      setBusyDeviceId(null);
    }
  };

  return createPortal(
    <AnimatePresence>
      {shouldShowModal && deviceLimitState && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md"
        >
          {confirmDevice && isFreePlan ? (
            /* Modal 2: Secondary Confirmation Modal for Remote Sign-Out on Free Plan */
            <motion.div
              key="device-limit-confirm"
              role="dialog"
              aria-modal="true"
              aria-labelledby="device-confirm-title"
              initial={{ opacity: 0, scale: 0.96, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 24 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="glass-card w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 pt-3 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-7 space-y-5 shadow-[0_28px_64px_-16px_rgba(0,0,0,0.8)]"
            >
              <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />

              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/10">
                  <AlertTriangle className="h-5 w-5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="device-confirm-title"
                    className="font-display text-lg font-semibold text-white"
                  >
                    {t('devices.remoteConfirmTitle')}
                  </h2>
                  <p className="mt-1.5 text-sm text-[#B8B8BE] leading-relaxed">
                    {t('devices.remoteConfirmBody')}
                  </p>
                </div>
              </div>

              <label className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-black/25 p-3.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={ackChecked}
                  onChange={(e) => setAckChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/25 bg-black/40 accent-[#97f2cc]"
                />
                <span className="text-xs font-medium text-white/90 leading-relaxed">
                  {t('devices.remoteConfirmCheckbox')}
                </span>
              </label>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={Boolean(busyDeviceId)}
                  onClick={() => {
                    setConfirmDevice(null);
                    setAckChecked(false);
                  }}
                  className="min-h-[44px] w-full sm:w-auto whitespace-nowrap rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-[#E5E5EA] hover:bg-white/[0.08] active:scale-[0.98] transition-all disabled:opacity-40"
                >
                  {t('settings.cancel')}
                </button>

                <button
                  type="button"
                  disabled={!ackChecked || Boolean(busyDeviceId)}
                  onClick={() => void handleRevokeSession(confirmDevice.device_id)}
                  style={{
                    backgroundColor: 'var(--accent-color)',
                    color: 'var(--accent-foreground, #1A1A1C)',
                  }}
                  className="bg-dynamic-accent min-h-[44px] w-full sm:w-auto whitespace-nowrap rounded-xl px-5 text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-35 disabled:pointer-events-none"
                >
                  {busyDeviceId ? t('devices.signingOut') : t('devices.remoteConfirmAgree')}
                </button>
              </div>
            </motion.div>
          ) : (
            /* Modal 1: Clean Device Limit Reached Modal */
            <motion.div
              key="device-limit-list"
              role="dialog"
              aria-modal="true"
              aria-labelledby="device-limit-title"
              initial={{ opacity: 0, scale: 0.96, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 24 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="glass-card w-full sm:max-w-md max-h-[90dvh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0 shadow-[0_28px_64px_-16px_rgba(0,0,0,0.8)]"
            >
              {/* Header */}
              <div className="shrink-0 px-6 pt-3 sm:pt-6 pb-4 border-b border-white/[0.08] space-y-2.5">
                <div className="sm:hidden mx-auto h-1.5 w-10 rounded-full bg-white/20" />
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-coral/30 bg-coral/10">
                    <ShieldAlert className="h-5 w-5 text-coral" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        id="device-limit-title"
                        className="font-display text-lg font-semibold text-white"
                      >
                        {t('devices.limitTitle')}
                      </h2>
                      <span className="rounded-full border border-coral/35 bg-coral/15 px-2.5 py-0.5 text-xs font-semibold text-coral tabular-nums">
                        {deviceLimitState.sessions.length} / {limits.maxDevices}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#B8B8BE] leading-relaxed">
                      {isFreePlan
                        ? t('devices.freeLimitSubtitle')
                        : t('devices.limitSubtitle').replace('{n}', String(limits.maxDevices))}
                    </p>
                  </div>
                </div>
              </div>

              {/* Active Device Card(s) */}
              <div className="flex-1 overflow-y-auto custom-scrollbar px-6 py-4 space-y-2.5">
                {deviceLimitState.sessions.map((session) => {
                  const isBusy = busyDeviceId === session.device_id;
                  return (
                    <div
                      key={session.device_id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-black/25 px-4 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="bg-dynamic-accent-soft border-dynamic-accent flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border">
                          <DeviceTypeIcon type={session.device_type} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            {session.os} · {session.browser}
                          </p>
                          <p className="truncate text-xs text-[#B8B8BE]">
                            {formatRelativeActive(session.last_active_at, t)}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(busyDeviceId) || canceling}
                        onClick={() => {
                          if (isFreePlan) {
                            setAckChecked(false);
                            setConfirmDevice(session);
                          } else {
                            void handleRevokeSession(session.device_id);
                          }
                        }}
                        className="min-h-[44px] sm:min-h-[38px] shrink-0 whitespace-nowrap rounded-xl border border-coral/30 bg-coral/10 px-3.5 text-xs font-semibold text-coral hover:bg-coral/20 active:scale-95 transition-all disabled:opacity-40"
                      >
                        {isBusy ? t('devices.signingOut') : t('devices.signOutDevice')}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Balanced Footer Buttons */}
              <div className="shrink-0 px-6 py-4 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                {isFreePlan && (
                  <button
                    type="button"
                    onClick={() => openUpgradeModal(t('billing.limit.cloudSync'))}
                    style={{
                      backgroundColor: 'var(--accent-color)',
                      color: 'var(--accent-foreground, #1A1A1C)',
                    }}
                    className="bg-dynamic-accent min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-xs font-semibold hover:opacity-90 active:scale-[0.98] transition-all"
                  >
                    <Crown className="h-4 w-4 shrink-0" />
                    <span>{t('devices.freeUpgradeShortCta')}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={Boolean(busyDeviceId) || canceling}
                  onClick={async () => {
                    setCanceling(true);
                    try {
                      await cancelDeviceLimit();
                    } finally {
                      setCanceling(false);
                    }
                  }}
                  className="min-h-[44px] w-full sm:w-auto sm:ml-auto shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-sm font-medium text-[#E5E5EA] hover:bg-white/[0.08] active:scale-[0.98] transition-all disabled:opacity-40"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>{t('nav.signOut')}</span>
                </button>
              </div>
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

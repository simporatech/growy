import { AlertTriangle, Crown, Lock } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

interface QuotaBannerProps {
  used: number;
  max: number;
  overQuotaMessage: string;
  nearQuotaMessage?: string;
  onUpgrade: () => void;
}

export function QuotaBanner({
  used,
  max,
  overQuotaMessage,
  nearQuotaMessage,
  onUpgrade,
}: QuotaBannerProps) {
  const { t } = useLanguage();
  if (!Number.isFinite(max)) return null;

  const isOver = max > 0 ? used > max : used > 0;
  const isNear = !isOver && max > 0 && Boolean(nearQuotaMessage) && used >= max * 0.8;

  if (!isOver && !isNear) return null;

  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 100;

  return (
    <div
      className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        isOver
          ? 'border-coral/35 bg-coral/10 text-coral'
          : 'border-amber-400/30 bg-amber-400/10 text-amber-200'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        {isOver ? (
          <Lock className="h-4 w-4 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
        )}
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-xs sm:text-sm font-medium leading-snug">
            {isOver ? overQuotaMessage : nearQuotaMessage}
          </p>
          <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-black/30">
            <div
              className={`h-full rounded-full transition-all ${
                isOver ? 'bg-coral' : 'bg-amber-400'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onUpgrade}
        style={{ color: 'var(--accent-foreground)' }}
        className="bg-dynamic-accent h-9 shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold hover:opacity-90 active:scale-95 transition-all"
      >
        <Crown className="h-3.5 w-3.5" />
        <span>{t('billing.upgradeCta')}</span>
      </button>
    </div>
  );
}

export function UsagePill({ used, max, label }: { used: number; max: number; label: string }) {
  const isUnlimited = !Number.isFinite(max);
  const isOver = !isUnlimited && (max > 0 ? used > max : used > 0);
  const isFull = !isUnlimited && max > 0 && used === max;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
        isOver
          ? 'border-coral/40 bg-coral/15 text-coral'
          : isFull
            ? 'border-amber-400/35 bg-amber-400/15 text-amber-300'
            : 'border-white/[0.1] bg-white/[0.05] text-[#B8B8BE]'
      }`}
    >
      <span>
        {used} / {isUnlimited ? '∞' : max}
      </span>
      <span className="font-normal opacity-85">{label}</span>
    </span>
  );
}


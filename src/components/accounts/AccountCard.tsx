import { motion } from 'framer-motion';
import { Lock, Pencil, Trash2 } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { Account } from '../../types/finance';
import { formatCurrencyAmount } from '../../utils/accountMetrics';
import { AccountIconBadge } from './AccountIconBadge';

interface AccountCardProps {
  account: Account;
  currentBalance: number;
  globalCurrency: string;
  convertedBalance: number;
  onEdit?: () => void;
  onDelete?: () => void;
  preview?: boolean;
  isOverQuotaLocked?: boolean;
  onLockedAction?: () => void;
}

function EmvChipSvg({ color, idSuffix }: { color: string; idSuffix: string }) {
  const gradId = `emv-metal-${idSuffix}`;
  return (
    <svg
      width="40"
      height="30"
      viewBox="0 0 40 30"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="rgba(255,255,255,0.30)" />
          <stop offset="45%" stopColor="rgba(255,255,255,0.10)" />
          <stop offset="100%" stopColor={`color-mix(in srgb, ${color} 28%, rgba(255,255,255,0.08))`} />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="38"
        height="28"
        rx="5.5"
        fill={`url(#${gradId})`}
        stroke={`color-mix(in srgb, ${color} 55%, rgba(255,255,255,0.38))`}
        strokeWidth="1.2"
      />
      {/* Internal EMV circuit pads */}
      <rect
        x="13.5"
        y="8.5"
        width="13"
        height="13"
        rx="2.5"
        stroke="rgba(255,255,255,0.38)"
        strokeWidth="1"
      />
      <path
        d="M1 10.5H13.5M1 19.5H13.5M26.5 10.5H39M26.5 19.5H39M13.5 1V8.5M26.5 1V8.5M13.5 21.5V29M26.5 21.5V29M1 15H13.5M26.5 15H39"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="0.95"
      />
      <line x1="20" y1="8.5" x2="20" y2="21.5" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8" />
    </svg>
  );
}

function ContactlessSvg({ color }: { color: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
      style={{ color: `color-mix(in srgb, ${color} 45%, rgba(255,255,255,0.65))` }}
    >
      <path
        d="M7.5 15.8C9.3 13.7 9.3 10.3 7.5 8.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M11 18.2C14.1 14.8 14.1 9.2 11 5.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M14.5 20.6C18.9 15.9 18.9 8.1 14.5 3.4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DebitCardBackdrop({ color }: { color: string }) {
  return (
    <>
      {/* Top-left diagonal glass sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(132deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.03) 26%, transparent 48%)`,
        }}
      />
      {/* Curved holographic / arc bands */}
      <svg
        aria-hidden="true"
        viewBox="0 0 320 220"
        preserveAspectRatio="xMaxYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
        fill="none"
      >
        <circle
          cx="290"
          cy="185"
          r="118"
          stroke={color}
          strokeOpacity="0.22"
          strokeWidth="22"
        />
        <circle
          cx="305"
          cy="195"
          r="82"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth="14"
        />
        <circle
          cx="275"
          cy="160"
          r="152"
          stroke={color}
          strokeOpacity="0.10"
          strokeWidth="1.2"
          strokeDasharray="6 6"
        />
      </svg>
    </>
  );
}

function CashBanknoteBackdrop({ color, currency }: { color: string; currency: string }) {
  return (
    <>
      {/* Delicate double-line banknote border + corner ornaments */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2.5 rounded-[18px] border"
        style={{ borderColor: `color-mix(in srgb, ${color} 22%, transparent)` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3.5 rounded-[14px] border border-dashed"
        style={{ borderColor: `color-mix(in srgb, ${color} 15%, rgba(255,255,255,0.08))` }}
      />

      {/* Guilloché / security wave bands */}
      <svg
        aria-hidden="true"
        viewBox="0 0 320 210"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
        fill="none"
      >
        <path
          d="M-10 155 C 50 130, 110 180, 175 152 C 235 126, 280 165, 330 140"
          stroke={color}
          strokeOpacity="0.13"
          strokeWidth="1.2"
        />
        <path
          d="M-10 165 C 50 140, 110 190, 175 162 C 235 136, 280 175, 330 150"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="1"
        />
        <path
          d="M-10 175 C 50 150, 110 200, 175 172 C 235 146, 280 185, 330 160"
          stroke={color}
          strokeOpacity="0.09"
          strokeWidth="1"
        />
      </svg>

      {/* Right-aligned engraved medallion watermark displaying currency code */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-28 w-28"
        fill="none"
      >
        <circle
          cx="60"
          cy="60"
          r="52"
          stroke={color}
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />
        <circle
          cx="60"
          cy="60"
          r="46"
          stroke={color}
          strokeOpacity="0.16"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <circle
          cx="60"
          cy="60"
          r="38"
          fill={color}
          fillOpacity="0.05"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth="1"
        />
        <text
          x="60"
          y="65"
          textAnchor="middle"
          fill={color}
          fillOpacity="0.32"
          fontSize="19"
          fontWeight="700"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          letterSpacing="2"
        >
          {currency.slice(0, 4)}
        </text>
      </svg>
    </>
  );
}

function BankBuildingBackdrop({ color }: { color: string }) {
  return (
    <>
      {/* Subtle architectural vertical hairline stripes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, transparent, transparent 23px, rgba(255,255,255,0.025) 24px)`,
        }}
      />
      {/* Refined classical bank facade SVG */}
      <svg
        aria-hidden="true"
        viewBox="0 0 140 130"
        className="pointer-events-none absolute right-2.5 bottom-1 h-32 w-32"
        fill="none"
      >
        {/* Triangular pediment roof */}
        <path
          d="M12 44L70 12L128 44H12Z"
          fill={color}
          fillOpacity="0.08"
          stroke={color}
          strokeOpacity="0.30"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M28 39L70 19L112 39H28Z"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        {/* Architrave band */}
        <rect
          x="16"
          y="44"
          width="108"
          height="7"
          rx="1"
          fill="rgba(255,255,255,0.05)"
          stroke={color}
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        {/* 4 fluted columns */}
        {[28, 52, 76, 100].map((x) => (
          <g key={x}>
            <rect
              x={x - 3}
              y="51"
              width="14"
              height="3.5"
              rx="1"
              fill={color}
              fillOpacity="0.16"
            />
            <rect
              x={x}
              y="54.5"
              width="8"
              height="46"
              fill="rgba(255,255,255,0.04)"
              stroke={color}
              strokeOpacity="0.22"
              strokeWidth="1.2"
            />
            <line
              x1={x + 4}
              y1="56"
              x2={x + 4}
              y2="99"
              stroke="rgba(255,255,255,0.10)"
              strokeWidth="0.9"
            />
            <rect
              x={x - 3}
              y="100.5"
              width="14"
              height="3.5"
              rx="1"
              fill={color}
              fillOpacity="0.16"
            />
          </g>
        ))}
        {/* Stepped foundation */}
        <rect
          x="14"
          y="104"
          width="112"
          height="6"
          rx="1.5"
          fill={color}
          fillOpacity="0.10"
          stroke={color}
          strokeOpacity="0.26"
          strokeWidth="1.2"
        />
        <rect
          x="8"
          y="110"
          width="124"
          height="7"
          rx="2"
          fill="rgba(255,255,255,0.05)"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1"
        />
      </svg>
    </>
  );
}

function DigitalWalletBackdrop({ color }: { color: string }) {
  const dots: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      dots.push({ x: col * 12 + 6, y: row * 12 + 6 });
    }
  }
  return (
    <>
      {/* Subtle diagonal fintech sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(125deg, color-mix(in srgb, ${color} 10%, transparent) 0%, transparent 45%)`,
        }}
      />
      {/* Upper-right dot-matrix grid */}
      <svg
        aria-hidden="true"
        viewBox="0 0 64 52"
        className="pointer-events-none absolute right-4 top-4 h-12 w-16 opacity-60"
        fill="none"
      >
        {dots.map((pt, i) => (
          <circle
            key={i}
            cx={pt.x}
            cy={pt.y}
            r="1.4"
            fill={color}
            fillOpacity={0.18 + (pt.x / 64) * 0.28}
          />
        ))}
      </svg>
      {/* Concentric NFC / wireless signal rings + minimal mobile-wallet silhouette */}
      <svg
        aria-hidden="true"
        viewBox="0 0 150 130"
        className="pointer-events-none absolute -right-4 -bottom-4 h-36 w-40"
        fill="none"
      >
        <circle cx="115" cy="95" r="34" stroke={color} strokeOpacity="0.22" strokeWidth="1.4" />
        <circle cx="115" cy="95" r="52" stroke={color} strokeOpacity="0.16" strokeWidth="1.2" />
        <circle cx="115" cy="95" r="70" stroke={color} strokeOpacity="0.10" strokeWidth="1" />
        {/* Minimal mobile wallet silhouette */}
        <rect
          x="74"
          y="42"
          width="48"
          height="70"
          rx="10"
          fill="rgba(255,255,255,0.03)"
          stroke={color}
          strokeOpacity="0.28"
          strokeWidth="1.5"
        />
        <rect
          x="81"
          y="56"
          width="34"
          height="22"
          rx="4"
          fill={color}
          fillOpacity="0.10"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1"
        />
        <line
          x1="91"
          y1="49"
          x2="105"
          y2="49"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </>
  );
}

function VaultSafeBackdrop({ color }: { color: string }) {
  const ticks = Array.from({ length: 16 }, (_, i) => i * 22.5);
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 140 140"
      className="pointer-events-none absolute -right-5 -bottom-6 h-36 w-36"
      fill="none"
    >
      {/* Outer recessed safe bezel */}
      <circle
        cx="70"
        cy="70"
        r="58"
        stroke={color}
        strokeOpacity="0.20"
        strokeWidth="2"
      />
      <circle
        cx="70"
        cy="70"
        r="48"
        fill={color}
        fillOpacity="0.05"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="1.2"
      />
      {/* Precision radial tick marks */}
      {ticks.map((deg) => (
        <line
          key={deg}
          x1="70"
          y1="25"
          x2="70"
          y2={deg % 90 === 0 ? '33' : '29'}
          stroke={color}
          strokeOpacity={deg % 90 === 0 ? '0.35' : '0.20'}
          strokeWidth={deg % 90 === 0 ? '1.8' : '1.1'}
          strokeLinecap="round"
          transform={`rotate(${deg} 70 70)`}
        />
      ))}
      {/* Rotating vault handle spokes */}
      <g stroke={color} strokeOpacity="0.28" strokeWidth="2.4" strokeLinecap="round">
        <line x1="70" y1="45" x2="70" y2="95" />
        <line x1="45" y1="70" x2="95" y2="70" />
        <line x1="52.3" y1="52.3" x2="87.7" y2="87.7" />
        <line x1="87.7" y1="52.3" x2="52.3" y2="87.7" />
      </g>
      {/* Central lock hub */}
      <circle
        cx="70"
        cy="70"
        r="12"
        fill="rgba(26,26,28,0.85)"
        stroke={color}
        strokeOpacity="0.38"
        strokeWidth="1.8"
      />
      <circle cx="70" cy="70" r="4.5" fill={color} fillOpacity="0.32" />
    </svg>
  );
}

export function AccountCard({
  account,
  currentBalance,
  globalCurrency,
  convertedBalance,
  onEdit,
  onDelete,
  preview = false,
  isOverQuotaLocked = false,
  onLockedAction,
}: AccountCardProps) {
  const { t } = useLanguage();
  const showConverted = account.currency !== globalCurrency;
  const formattedNative = formatCurrencyAmount(currentBalance, account.currency);
  const formattedConverted = formatCurrencyAmount(convertedBalance, globalCurrency);

  const typeLabel = t(`accounts.type.${account.type}` as const);
  const safeId = (account.id || 'preview').replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <motion.article
      layout={!preview}
      initial={preview ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 340, damping: 30 }}
      className="glass-card group relative overflow-hidden p-5 sm:p-6 flex flex-col justify-between min-h-[208px]"
      style={{
        backgroundImage: `radial-gradient(95% 85% at 95% 5%, color-mix(in srgb, ${account.color} 18%, transparent) 0%, transparent 62%), linear-gradient(160deg, color-mix(in srgb, ${account.color} 7%, rgba(51,51,51,0.45)) 0%, rgba(26,26,28,0.55) 100%)`,
        borderColor: `color-mix(in srgb, ${account.color} 22%, rgba(255,255,255,0.08))`,
      }}
    >
      {/* Type-Specific Fintech Visual Motifs */}
      {account.type === 'debit_card' && <DebitCardBackdrop color={account.color} />}
      {account.type === 'cash' && (
        <CashBanknoteBackdrop color={account.color} currency={account.currency} />
      )}
      {account.type === 'bank' && <BankBuildingBackdrop color={account.color} />}
      {account.type === 'digital_wallet' && <DigitalWalletBackdrop color={account.color} />}
      {account.type === 'other' && <VaultSafeBackdrop color={account.color} />}

      {/* Top Row */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <AccountIconBadge
            iconId={account.iconId}
            color={account.color}
            accountType={account.type}
            size="md"
          />
          <div className="min-w-0">
            <h3 className="font-display text-lg font-semibold text-white line-clamp-2 break-words">
              {account.name || t('accountModal.namePlaceholder')}
            </h3>
            <p className="text-[13px] text-[#B8B8BE] truncate">
              {typeLabel} · <span className="font-mono text-white/85">{account.currency}</span>
            </p>
            {isOverQuotaLocked && (
              <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-coral/35 bg-coral/15 px-2 py-0.5 text-[11px] font-semibold text-coral">
                <Lock className="h-3 w-3 shrink-0" />
                <span>{t('billing.readOnlyBadge')}</span>
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        {!preview && (onEdit || onDelete) && (
          <div className="flex items-center gap-1 shrink-0">
            {onEdit && (
              <button
                type="button"
                onClick={isOverQuotaLocked ? onLockedAction : onEdit}
                aria-label={t('accounts.edit')}
                title={isOverQuotaLocked ? t('billing.readOnlyBadge') : t('accounts.edit')}
                className={`flex h-11 w-11 items-center justify-center rounded-xl transition-all active:scale-95 ${
                  isOverQuotaLocked
                    ? 'text-coral/80 hover:bg-coral/15'
                    : 'text-[#B8B8BE] hover:bg-white/[0.1] hover:text-white'
                }`}
              >
                {isOverQuotaLocked ? <Lock className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                aria-label={t('accounts.delete')}
                title={t('accounts.delete')}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[#B8B8BE] hover:bg-coral/15 hover:text-coral active:scale-95 transition-all"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Middle Details per Account Type */}
      {account.type === 'debit_card' ? (
        <div className="relative z-10 mt-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <EmvChipSvg color={account.color} idSuffix={safeId} />
            <ContactlessSvg color={account.color} />
          </div>
          <span className="font-mono text-[13px] tracking-[0.22em] text-white/70 select-none whitespace-nowrap">
            •••• •••• ••••
          </span>
        </div>
      ) : (
        <div className="relative z-10 mt-5">
          <span
            className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[13px] font-medium backdrop-blur-sm"
            style={{
              backgroundColor: `color-mix(in srgb, ${account.color} 14%, rgba(26,26,28,0.45))`,
              borderColor: `color-mix(in srgb, ${account.color} 32%, transparent)`,
              color: account.color,
            }}
          >
            {t(`accounts.badge.${account.type}` as const)}
          </span>
        </div>
      )}

      {/* Bottom Balance Row */}
      <div className="relative z-10 mt-5 pt-3.5 border-t border-white/[0.1] flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p
            className={`font-display text-2xl font-semibold tracking-[-0.02em] tabular-nums whitespace-nowrap ${
              currentBalance < 0 ? 'text-coral' : 'text-white'
            }`}
          >
            {formattedNative}
          </p>
          {showConverted && (
            <p className="mt-0.5 text-[13px] text-[#B8B8BE] tabular-nums whitespace-nowrap">
              {t('accounts.equivalentIn')} {formattedConverted}
            </p>
          )}
        </div>
      </div>
    </motion.article>
  );
}

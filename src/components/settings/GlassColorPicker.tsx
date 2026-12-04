import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

interface GlassColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  label: string;
}

interface HSV {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function hexToHsv(hex: string): HSV {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { h: 155, s: 38, v: 95 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

function hsvToHex({ h, s, v }: HSV): string {
  const sNorm = s / 100;
  const vNorm = v / 100;
  const c = vNorm * sNorm;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = vNorm - c;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (h < 60) [rPrime, gPrime, bPrime] = [c, x, 0];
  else if (h < 120) [rPrime, gPrime, bPrime] = [x, c, 0];
  else if (h < 180) [rPrime, gPrime, bPrime] = [0, c, x];
  else if (h < 240) [rPrime, gPrime, bPrime] = [0, x, c];
  else if (h < 300) [rPrime, gPrime, bPrime] = [x, 0, c];
  else [rPrime, gPrime, bPrime] = [c, 0, x];

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');

  return `#${toHex(rPrime)}${toHex(gPrime)}${toHex(bPrime)}`;
}

export function GlassColorPicker({ value, onChange, label }: GlassColorPickerProps) {
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(value));
  const [hexDraft, setHexDraft] = useState(value.toUpperCase());

  const containerRef = useRef<HTMLDivElement>(null);
  const padRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);

  // Sync external value changes (e.g., clicking a preset swatch)
  useEffect(() => {
    setHsv(hexToHsv(value));
    setHexDraft(value.toUpperCase());
  }, [value]);

  // Lock body scroll and close on Escape while modal is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const commitHsv = useCallback(
    (next: HSV) => {
      setHsv(next);
      const nextHex = hsvToHex(next);
      setHexDraft(nextHex.toUpperCase());
      onChange(nextHex);
    },
    [onChange]
  );

  const updateFromPad = useCallback(
    (clientX: number, clientY: number) => {
      const rect = padRef.current?.getBoundingClientRect();
      if (!rect) return;
      const s = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
      const v = clamp((1 - (clientY - rect.top) / rect.height) * 100, 0, 100);
      commitHsv({ ...hsv, s, v });
    },
    [hsv, commitHsv]
  );

  const updateFromHue = useCallback(
    (clientX: number) => {
      const rect = hueRef.current?.getBoundingClientRect();
      if (!rect) return;
      const h = clamp(((clientX - rect.left) / rect.width) * 360, 0, 360);
      commitHsv({ ...hsv, h });
    },
    [hsv, commitHsv]
  );

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPad(e.clientX, e.clientY);
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateFromPad(e.clientX, e.clientY);
  };

  const handleHuePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromHue(e.clientX);
  };

  const handleHuePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateFromHue(e.clientX);
  };

  const handleHexInput = (raw: string) => {
    const cleaned = raw.startsWith('#') ? raw : `#${raw}`;
    setHexDraft(cleaned.toUpperCase());
    if (/^#[0-9A-Fa-f]{6}$/.test(cleaned)) {
      setHsv(hexToHsv(cleaned));
      onChange(cleaned.toLowerCase());
    }
  };

  const hueColor = `hsl(${hsv.h}, 100%, 50%)`;

  return (
    <div ref={containerRef} className="relative ml-auto">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={label}
        className="inline-flex min-h-[44px] items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-black/25 px-3 py-2 hover:border-white/[0.18] active:scale-[0.98] transition-all"
      >
        <span className="text-xs font-medium text-[#A3A3A3]">{label}</span>
        <span
          className="h-5 w-5 rounded-lg border border-white/20 shrink-0"
          style={{ backgroundColor: value }}
        />
        <span className="font-mono text-xs text-white/90 uppercase tabular-nums">
          {value}
        </span>
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setOpen(false)}
                className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label={label}
                  initial={{ opacity: 0, scale: 0.94, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, y: 12 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-[300px] rounded-2xl bg-[#242426]/95 backdrop-blur-2xl border border-white/[0.12] p-4 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.6)]"
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-xs font-semibold text-white">{label}</span>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      aria-label="Close"
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-[#A3A3A3] hover:bg-white/[0.08] hover:text-white transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* 2D Saturation / Brightness Pad */}
                  <div
                    ref={padRef}
                    onPointerDown={handlePadPointerDown}
                    onPointerMove={handlePadPointerMove}
                    className="relative h-40 w-full rounded-xl overflow-hidden cursor-crosshair touch-none select-none border border-white/[0.08]"
                    style={{ backgroundColor: hueColor }}
                  >
                    <div
                      className="absolute inset-0"
                      style={{ background: 'linear-gradient(to right, #FFFFFF, transparent)' }}
                    />
                    <div
                      className="absolute inset-0"
                      style={{ background: 'linear-gradient(to top, #000000, transparent)' }}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
                      style={{
                        left: `${hsv.s}%`,
                        top: `${100 - hsv.v}%`,
                        backgroundColor: value,
                      }}
                    />
                  </div>

                  {/* Hue Spectrum Slider */}
                  <div
                    ref={hueRef}
                    onPointerDown={handleHuePointerDown}
                    onPointerMove={handleHuePointerMove}
                    className="relative mt-3.5 h-4 w-full rounded-full cursor-pointer touch-none select-none border border-white/[0.1]"
                    style={{
                      background:
                        'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
                    }}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.5)]"
                      style={{
                        left: `${(hsv.h / 360) * 100}%`,
                        backgroundColor: hueColor,
                      }}
                    />
                  </div>

                  {/* Editable Hex Input */}
                  <div className="mt-3.5 flex items-center gap-2.5">
                    <span
                      className="h-9 w-9 shrink-0 rounded-xl border border-white/[0.12]"
                      style={{ backgroundColor: value }}
                    />
                    <input
                      type="text"
                      maxLength={7}
                      value={hexDraft}
                      onChange={(e) => handleHexInput(e.target.value)}
                      aria-label="Hex color code"
                      className="focus-dynamic-accent w-full rounded-xl bg-black/30 border border-white/[0.08] px-3 py-2 font-mono text-base sm:text-xs uppercase text-white outline-none transition-colors"
                    />
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}


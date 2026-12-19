export interface PresetColor {
  id: string;
  name: string;
  hex: string;
}

/**
 * Single source of truth for all color pickers and preset swatches across Growy.
 * 20 distinct, high-contrast colors tuned for dark #333333 glassmorphic surfaces.
 */
export const PRESET_COLORS: PresetColor[] = [
  { id: 'mint', name: 'Growy Mint', hex: '#97f2cc' },
  { id: 'emerald', name: 'Emerald', hex: '#34d399' },
  { id: 'teal', name: 'Teal', hex: '#2dd4bf' },
  { id: 'cyan', name: 'Ocean Cyan', hex: '#22d3ee' },
  { id: 'sky', name: 'Sky Blue', hex: '#38bdf8' },
  { id: 'blue', name: 'Cobalt Blue', hex: '#60a5fa' },
  { id: 'indigo', name: 'Indigo', hex: '#818cf8' },
  { id: 'violet', name: 'Royal Violet', hex: '#a78bfa' },
  { id: 'purple', name: 'Orchid Purple', hex: '#c084fc' },
  { id: 'fuchsia', name: 'Fuchsia', hex: '#e879f9' },
  { id: 'pink', name: 'Rose Pink', hex: '#f472b6' },
  { id: 'rose', name: 'Coral Rose', hex: '#fb7185' },
  { id: 'red', name: 'Crimson Red', hex: '#ef4444' },
  { id: 'coral', name: 'Warm Coral', hex: '#f87171' },
  { id: 'orange', name: 'Tangerine', hex: '#fb923c' },
  { id: 'amber', name: 'Sunset Amber', hex: '#fbbf24' },
  { id: 'yellow', name: 'Solar Yellow', hex: '#facc15' },
  { id: 'lime', name: 'Electric Lime', hex: '#a3e635' },
  { id: 'slate', name: 'Cool Slate', hex: '#94a3b8' },
  { id: 'silver', name: 'Platinum Silver', hex: '#cbd5e1' },
];

/**
 * Automatic semantic coloring for Loans (manual color picker removed from Loan forms).
 * - payable (owed by me / debt against / en contra): Semantic Red
 * - receivable (owed to me / incoming / a favor): Growy Mint Green
 */
export const LOAN_SEMANTIC_COLORS = {
  payable: '#ef4444',
  receivable: '#97f2cc',
} as const;

export function getLoanSemanticColor(direction: 'payable' | 'receivable'): string {
  return direction === 'payable'
    ? LOAN_SEMANTIC_COLORS.payable
    : LOAN_SEMANTIC_COLORS.receivable;
}

export function getSwatchCheckColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#1A1A1C';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.45 ? '#1A1A1C' : '#FFFFFF';
}


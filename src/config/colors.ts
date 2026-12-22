export interface PresetColor {
  id: string;
  name: string;
  hex: string;
}

/**
 * Single source of truth for ALL color pickers across Growy.
 * 20 curated soft-pastel fintech colors (10 × 2 grid) anchored by SIMPORA Mint (#97F2CC).
 */
export const GROWY_COLOR_PALETTE: PresetColor[] = [
  // Row 1 — Cool & Fresh
  { id: 'mint', name: 'Mint', hex: '#97F2CC' },
  { id: 'seafoam', name: 'Seafoam', hex: '#8EE5C8' },
  { id: 'soft-teal', name: 'Soft Teal', hex: '#7FD9C6' },
  { id: 'ice-cyan', name: 'Ice Cyan', hex: '#80D4E8' },
  { id: 'soft-sky', name: 'Soft Sky', hex: '#85C1F2' },
  { id: 'periwinkle', name: 'Periwinkle', hex: '#8FA8F8' },
  { id: 'soft-indigo', name: 'Soft Indigo', hex: '#A99BF5' },
  { id: 'lavender', name: 'Lavender', hex: '#C49BF2' },
  { id: 'soft-orchid', name: 'Soft Orchid', hex: '#E09CE8' },
  { id: 'blush-pink', name: 'Blush Pink', hex: '#F29DC8' },
  // Row 2 — Warm & Neutral
  { id: 'soft-rose', name: 'Soft Rose', hex: '#F49DA4' },
  { id: 'coral-pastel', name: 'Coral Pastel', hex: '#F2998D' },
  { id: 'soft-peach', name: 'Soft Peach', hex: '#F5AD84' },
  { id: 'warm-amber', name: 'Warm Amber', hex: '#F6C177' },
  { id: 'soft-gold', name: 'Soft Gold', hex: '#F5DA7F' },
  { id: 'soft-pistachio', name: 'Soft Pistachio', hex: '#D8E88A' },
  { id: 'soft-sage', name: 'Soft Sage', hex: '#B2E89B' },
  { id: 'cool-slate', name: 'Cool Slate', hex: '#A3B8C8' },
  { id: 'mist-gray', name: 'Mist Gray', hex: '#B8C2CC' },
  { id: 'soft-silver', name: 'Soft Silver', hex: '#D1D5DB' },
];

export const PRESET_COLORS = GROWY_COLOR_PALETTE;

/**
 * Automatic semantic coloring for Loans (manual color picker removed from Loan forms).
 * - payable (owed by me / debt against / en contra): Coral Pastel (#F2998D)
 * - receivable (owed to me / incoming / a favor): SIMPORA Mint (#97F2CC)
 */
export const LOAN_SEMANTIC_COLORS = {
  payable: '#F2998D',
  receivable: '#97F2CC',
} as const;

export const EXPENSE_SEMANTIC_COLOR = '#F2998D';

export function getLoanSemanticColor(direction: 'payable' | 'receivable'): string {
  return direction === 'payable'
    ? LOAN_SEMANTIC_COLORS.payable
    : LOAN_SEMANTIC_COLORS.receivable;
}

export function getSwatchCheckColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#111111';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.35 ? '#111111' : '#FFFFFF';
}

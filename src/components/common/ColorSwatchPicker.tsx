import { Check } from 'lucide-react';
import { GROWY_COLOR_PALETTE, getSwatchCheckColor } from '../../config/colors';

interface ColorSwatchPickerProps {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel?: string;
}

/**
 * Standardized 10 × 2 soft-pastel swatch picker used across all Growy modules.
 * Zero custom hex inputs and zero flickering hover glow effects.
 */
export function ColorSwatchPicker({
  value,
  onChange,
  ariaLabel = 'Color palette',
}: ColorSwatchPickerProps) {
  const normalizedValue = (value || '').trim().toLowerCase();

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="grid grid-cols-5 sm:grid-cols-10 gap-2.5 w-full"
    >
      {GROWY_COLOR_PALETTE.map((preset) => {
        const isSelected = normalizedValue === preset.hex.toLowerCase();
        return (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={preset.name}
            title={preset.name}
            onClick={() => onChange(preset.hex)}
            className={`relative mx-auto flex h-9 w-9 sm:h-9 sm:w-9 items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 active:scale-95 ${
              isSelected
                ? 'ring-2 ring-white ring-offset-2 ring-offset-[#1a1a1a]'
                : ''
            }`}
            style={{ backgroundColor: preset.hex }}
          >
            {isSelected && (
              <Check
                className="h-4 w-4 stroke-[2.75]"
                style={{ color: getSwatchCheckColor(preset.hex) }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}


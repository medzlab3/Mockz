import React from 'react';
import { Pipette } from 'lucide-react';

// ─────────────────────────────────────────────────────────────
//  Sélecteur de couleur compact : trois cercles côte à côte —
//  Noir, Blanc, puis la couleur personnalisée (pipette). Sans texte
//  pour tenir deux sélecteurs (principale + secondaire) sur une ligne.
// ─────────────────────────────────────────────────────────────

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export interface ColorPreset {
  label: string;
  value: string;
}

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  /** Masque le libellé au-dessus (utile pour une rangée compacte). */
  hideLabel?: boolean;
}

const PRESETS: ColorPreset[] = [
  { label: 'Noir', value: '#1a1612' },
  { label: 'Blanc', value: '#f4f1ea' }
];

export const ColorField: React.FC<ColorFieldProps> = ({
  label,
  value,
  onChange,
  hideLabel = false
}) => {
  const safe = HEX_RE.test(value) ? value : '#ffc300';
  const isPreset = PRESETS.some((p) => p.value.toLowerCase() === safe.toLowerCase());

  return (
    <div className="min-w-0">
      {!hideLabel && (
        <span className="block truncate text-[10px] font-semibold text-dark-400">{label}</span>
      )}
      <div className={`flex items-center gap-1.5 ${hideLabel ? '' : 'mt-1.5'}`}>
        {PRESETS.map((preset) => {
          const active = safe.toLowerCase() === preset.value.toLowerCase();
          return (
            <button
              key={preset.value}
              type="button"
              onClick={() => onChange(preset.value)}
              aria-pressed={active}
              aria-label={`${label} · ${preset.label}`}
              title={`${label} · ${preset.label}`}
              className={`h-8 w-8 flex-shrink-0 rounded-full border-2 transition-all ${
                active
                  ? 'border-gold-400 ring-2 ring-gold-400/30'
                  : 'border-white/25 hover:border-gold-400/50'
              }`}
              style={{ backgroundColor: preset.value }}
            />
          );
        })}

        <label
          title={`${label} · couleur personnalisée (ouvrir la pipette)`}
          aria-label={`${label} · pipette`}
          className={`relative flex h-8 w-8 flex-shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition-all focus-within:border-gold-400 ${
            !isPreset
              ? 'border-gold-400 ring-2 ring-gold-400/30'
              : 'border-white/25 hover:border-gold-400/50'
          }`}
        >
          <span
            aria-hidden="true"
            className="h-full w-full rounded-full"
            style={{
              background: isPreset
                ? 'conic-gradient(#e05a7a, #ffc300, #5fd48a, #5fb4ff, #b07cff, #e05a7a)'
                : safe
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-dark-950/35 text-white"
          >
            <Pipette className="h-3 w-3" />
          </span>
          <input
            type="color"
            value={safe}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${label} · sélecteur de couleur`}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );
};

export default ColorField;

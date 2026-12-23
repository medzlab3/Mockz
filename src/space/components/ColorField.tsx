import React from 'react';
import { Pipette } from 'lucide-react';

// ─────────────────────────────────────────────────────────────
//  Sélecteur de couleur direct : Noir / Blanc en un clic,
//  + pipette qui ouvre immédiatement le sélecteur natif (avec HEX).
//  Aucun panneau intermédiaire, aucun champ hex inline à tronquer.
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
}

const PRESETS: ColorPreset[] = [
  { label: 'Noir', value: '#1a1612' },
  { label: 'Blanc', value: '#f4f1ea' }
];

export const ColorField: React.FC<ColorFieldProps> = ({ label, value, onChange }) => {
  const safe = HEX_RE.test(value) ? value : '#ffc300';
  const isPreset = PRESETS.some((p) => p.value.toLowerCase() === safe.toLowerCase());

  return (
    <div>
      <span className="text-[10px] font-semibold text-dark-400">{label}</span>
      <div className="mt-1.5 flex items-center gap-1.5">
        {PRESETS.map((preset) => {
          const active = safe.toLowerCase() === preset.value.toLowerCase();
          return (
            <button
              key={preset.value}
              type="button"
              onClick={() => onChange(preset.value)}
              aria-pressed={active}
              className={`flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 text-[10px] font-semibold transition-colors ${
                active
                  ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                  : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
              }`}
            >
              <span
                className="h-3.5 w-3.5 flex-shrink-0 rounded-full border border-white/20"
                style={{ backgroundColor: preset.value }}
              />
              <span className="truncate">{preset.label}</span>
            </button>
          );
        })}

        <label
          title={`${label} — ouvrir le sélecteur de couleur`}
          aria-label={`${label} — pipette`}
          className={`relative flex h-8 w-10 flex-shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg border transition-colors focus-within:border-gold-400/70 ${
            !isPreset
              ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
              : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
          }`}
        >
          <span
            className="h-3.5 w-3.5 rounded-full border border-white/20"
            style={{ backgroundColor: safe }}
          />
          <Pipette className="h-3 w-3" />
          <input
            type="color"
            value={safe}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${label} — sélecteur de couleur`}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );
};

export default ColorField;

import React, { useEffect, useRef, useState } from 'react';

// ─────────────────────────────────────────────────────────────
//  Sélecteur de couleur compact : Noir / Blanc en un clic,
//  pipette native + saisie de code hexadécimal.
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
  presets?: ColorPreset[];
}

const DEFAULT_PRESETS: ColorPreset[] = [
  { label: 'Noir', value: '#1a1612' },
  { label: 'Blanc', value: '#f4f1ea' }
];

export const ColorField: React.FC<ColorFieldProps> = ({
  label,
  value,
  onChange,
  presets = DEFAULT_PRESETS
}) => {
  const safe = HEX_RE.test(value) ? value : '#ffc300';
  const [draft, setDraft] = useState(value.replace('#', '').toUpperCase());
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) setDraft(safe.replace('#', '').toUpperCase());
  }, [safe]);

  return (
    <div>
      <span className="text-[10px] font-semibold text-dark-500">{label}</span>
      <div className="mt-1.5 flex items-center gap-1.5">
        {presets.map((preset) => {
          const active = safe.toLowerCase() === preset.value.toLowerCase();
          return (
            <button
              key={preset.value}
              type="button"
              onClick={() => onChange(preset.value)}
              aria-pressed={active}
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                active
                  ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                  : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
              }`}
            >
              <span
                className="h-3.5 w-3.5 rounded-full border border-white/20"
                style={{ backgroundColor: preset.value }}
              />
              {preset.label}
            </button>
          );
        })}

        <label
          className="relative h-7 w-7 flex-shrink-0 cursor-pointer overflow-hidden rounded-full border border-dark-600 transition-colors hover:border-gold-400/60"
          title="Couleur personnalisée"
        >
          <span className="pointer-events-none absolute inset-0" style={{ backgroundColor: safe }} />
          <input
            type="color"
            value={safe}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={`${label} — couleur personnalisée`}
          />
        </label>

        <div className="flex min-w-0 flex-1 items-center rounded-lg border border-dark-700/70 bg-dark-950/70 px-2 transition-colors focus-within:border-gold-400/60">
          <span className="font-mono text-[10px] text-dark-500">#</span>
          <input
            type="text"
            value={draft}
            maxLength={6}
            spellCheck={false}
            onFocus={() => {
              focusedRef.current = true;
            }}
            onChange={(e) => {
              const raw = e.target.value
                .toUpperCase()
                .replace(/[^0-9A-F]/g, '')
                .slice(0, 6);
              setDraft(raw);
              if (raw.length === 6) onChange(`#${raw.toLowerCase()}`);
            }}
            onBlur={() => {
              focusedRef.current = false;
              setDraft(safe.replace('#', '').toUpperCase());
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
            }}
            className="w-full min-w-0 bg-transparent px-1 py-1.5 font-mono text-[11px] font-semibold uppercase text-dark-100 outline-none"
            aria-label={`${label} — code hexadécimal`}
          />
        </div>
      </div>
    </div>
  );
};

export default ColorField;

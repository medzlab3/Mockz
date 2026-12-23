import React, { useEffect, useRef, useState } from 'react';
import { Pipette } from 'lucide-react';

// ─────────────────────────────────────────────────────────────
//  Sélecteur de couleur compact : Noir / Blanc en un clic,
//  pipette qui déplie la saisie hexadécimale + le sélecteur natif.
//  Le code hex n'occupe jamais la ligne principale (pas de troncature).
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
  const [draft, setDraft] = useState(value.replace('#', '').toUpperCase());
  const [open, setOpen] = useState(false);
  const focusedRef = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusedRef.current) setDraft(safe.replace('#', '').toUpperCase());
  }, [safe]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: Event) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    // Capture : ferme même si le canvas 3D intercepte le pointeur
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('touchstart', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('touchstart', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const isPreset = PRESETS.some((p) => p.value.toLowerCase() === safe.toLowerCase());

  return (
    <div ref={rootRef}>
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

        <button
          type="button"
          aria-label={`${label} — pipette`}
          aria-expanded={open}
          title="Pipette : saisir un code hex ou choisir une couleur"
          onClick={() => setOpen((v) => !v)}
          className={`flex h-8 w-10 flex-shrink-0 items-center justify-center gap-1 rounded-lg border transition-colors ${
            open || !isPreset
              ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
              : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
          }`}
        >
          <span
            className="h-3.5 w-3.5 rounded-full border border-white/20"
            style={{ backgroundColor: safe }}
          />
          <Pipette className="h-3 w-3" />
        </button>
      </div>

      {open && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-dark-700/70 bg-dark-950/70 p-1.5">
          <label
            title="Ouvrir le sélecteur de couleur"
            className="relative flex h-8 w-8 flex-shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dark-600 transition-colors hover:border-gold-400/60"
          >
            <span
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: safe }}
            />
            <Pipette className="pointer-events-none relative h-3.5 w-3.5 text-white mix-blend-difference" />
            <input
              type="color"
              value={safe}
              onChange={(e) => onChange(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              aria-label={`${label} — sélecteur de couleur`}
            />
          </label>

          <div className="flex min-w-0 flex-1 items-center rounded-lg border border-dark-700/70 bg-dark-950 px-2 transition-colors focus-within:border-gold-400/60">
            <span className="flex-shrink-0 font-mono text-[10px] text-dark-400">#</span>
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
              className="w-full min-w-0 bg-transparent px-1 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.04em] text-dark-100 outline-none"
              aria-label={`${label} — code hexadécimal`}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default ColorField;

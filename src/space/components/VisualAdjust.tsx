import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { PanelVisual } from '../types';
import {
  VISUAL_OFFSET_LIMIT,
  VISUAL_ROTATION_MAX,
  VISUAL_ROTATION_MIN,
  VISUAL_SCALE_MAX,
  VISUAL_SCALE_MIN,
  bleedFrame,
  hasVisualEdits,
  sanitizeVisualFrame
} from '../visualTransform';

export interface VisualAdjustProps {
  visual: PanelVisual;
  onChange: (patch: Partial<PanelVisual>) => void;
  /** Affiche le choix Impression / Découpe (transparence). */
  showAlpha?: boolean;
  hasAlpha?: boolean;
}

const chipClass = (active: boolean) =>
  `rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
    active
      ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
      : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
  }`;

/**
 * Réglages de cadrage d'un visuel : ajustement de la face (contenir, couvrir,
 * remplir, fond perdu), recadrage horizontal / vertical, zoom, rotation et
 * gestion de la transparence.
 */
export const VisualAdjust: React.FC<VisualAdjustProps> = ({
  visual,
  onChange,
  showAlpha = false,
  hasAlpha
}) => {
  const frame = sanitizeVisualFrame(visual);
  const scalePct = Math.round(frame.scale * 100);
  const offXPct = Math.round(frame.offsetX * 100);
  const offYPct = Math.round(frame.offsetY * 100);
  const rotDeg = Math.round((frame.rotation * 180) / Math.PI);
  const edited = hasVisualEdits(visual);
  const bleedOn = frame.fit === 'cover' && Math.abs(frame.scale - 1.12) < 0.01;
  return (
    <div className="space-y-3">
      <div>
        <span className="text-[10px] font-semibold text-dark-400">Ajustement</span>
        <div className="mt-1.5 grid grid-cols-4 gap-1.5">
          {(
            [
              ['contain', 'Contenir'],
              ['cover', 'Couvrir'],
              ['fill', 'Remplir']
            ] as const
          ).map(([fit, label]) => (
            <button
              key={fit}
              type="button"
              onClick={() => onChange({ fit })}
              aria-pressed={frame.fit === fit}
              className={chipClass(frame.fit === fit)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            title="Couvrir la face et déborder de 12 % (fond perdu)"
            onClick={() => onChange(bleedFrame(visual))}
            aria-pressed={bleedOn}
            className={chipClass(bleedOn)}
          >
            Fond perdu
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
        <label className="block">
          <span className="flex items-center justify-between gap-2 text-[10px] font-semibold text-dark-400">
            <span>Cadrage horizontal</span>
            <em className="font-mono not-italic text-dark-300">
              {offXPct > 0 ? '+' : ''}
              {offXPct} %
            </em>
          </span>
          <input
            type="range"
            min={-VISUAL_OFFSET_LIMIT}
            max={VISUAL_OFFSET_LIMIT}
            step={1}
            value={offXPct}
            onChange={(e) => onChange({ offsetX: Number(e.target.value) / 100 })}
            aria-label="Cadrage horizontal du visuel"
          />
        </label>
        <label className="block">
          <span className="flex items-center justify-between gap-2 text-[10px] font-semibold text-dark-400">
            <span>Cadrage vertical</span>
            <em className="font-mono not-italic text-dark-300">
              {offYPct > 0 ? '+' : ''}
              {offYPct} %
            </em>
          </span>
          <input
            type="range"
            min={-VISUAL_OFFSET_LIMIT}
            max={VISUAL_OFFSET_LIMIT}
            step={1}
            value={offYPct}
            onChange={(e) => onChange({ offsetY: Number(e.target.value) / 100 })}
            aria-label="Cadrage vertical du visuel"
          />
        </label>
        <label className="block">
          <span className="flex items-center justify-between gap-2 text-[10px] font-semibold text-dark-400">
            <span>Zoom</span>
            <em className="font-mono not-italic text-dark-300">{scalePct} %</em>
          </span>
          <input
            type="range"
            min={Math.round(VISUAL_SCALE_MIN * 100)}
            max={Math.round(VISUAL_SCALE_MAX * 100)}
            step={5}
            value={scalePct}
            onChange={(e) => onChange({ scale: Number(e.target.value) / 100 })}
            aria-label="Zoom du visuel"
          />
        </label>
        <label className="block">
          <span className="flex items-center justify-between gap-2 text-[10px] font-semibold text-dark-400">
            <span>Rotation</span>
            <em className="font-mono not-italic text-dark-300">{rotDeg}°</em>
          </span>
          <input
            type="range"
            min={VISUAL_ROTATION_MIN}
            max={VISUAL_ROTATION_MAX}
            step={1}
            value={rotDeg}
            onChange={(e) => onChange({ rotation: (Number(e.target.value) * Math.PI) / 180 })}
            aria-label="Rotation du visuel"
          />
        </label>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-dark-400">
          {edited ? 'Cadrage retouché' : 'Cadrage d’origine'}
        </span>
        <button
          type="button"
          disabled={!edited}
          onClick={() =>
            onChange({ fit: 'contain', scale: 1, offsetX: 0, offsetY: 0, rotation: 0 })
          }
          className="inline-flex items-center gap-1 rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-35"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Réinitialiser
        </button>
      </div>

      {showAlpha && (
        <div>
          <span className="text-[10px] font-semibold text-dark-400">Transparence</span>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            {(
              [
                ['substrate', 'Impression', 'Le transparent laisse voir le support.'],
                ['cutout', 'Découpe', 'Silhouette découpée : on voit à travers.']
              ] as const
            ).map(([mode, label, hint]) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChange({ alphaMode: mode })}
                aria-pressed={frame.fit ? visual.alphaMode === mode : false}
                className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  visual.alphaMode === mode
                    ? 'border-gold-400/60 bg-gold-400/10'
                    : 'border-dark-700/70 bg-dark-950/50 hover:border-dark-500'
                }`}
              >
                <span
                  className={`block text-[10px] font-bold ${
                    visual.alphaMode === mode ? 'text-gold-400' : 'text-dark-200'
                  }`}
                >
                  {label}
                </span>
                <span className="mt-0.5 block text-[10px] leading-snug text-dark-400">{hint}</span>
              </button>
            ))}
          </div>
          {hasAlpha && (
            <p className="mt-1.5 text-[10px] text-gold-400/80">
              Ce visuel contient de la transparence (PNG/SVG alpha).
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default VisualAdjust;

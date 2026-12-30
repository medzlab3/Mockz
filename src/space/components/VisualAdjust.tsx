import React, { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { PanelVisual } from '../types';
import {
  VISUAL_OFFSET_LIMIT,
  VISUAL_ROTATION_MAX,
  VISUAL_ROTATION_MIN,
  VISUAL_SCALE_MAX,
  VISUAL_SCALE_MIN,
  bleedFrame,
  computeVisualDraw,
  customBleedFrame,
  normalizeCustomBleed,
  hasVisualEdits,
  sanitizeVisualFrame
} from '../visualTransform';

export interface VisualAdjustProps {
  visual: PanelVisual;
  onChange: (patch: Partial<PanelVisual>) => void;
  /** Affiche le choix Impression / Découpe (transparence). */
  showAlpha?: boolean;
  hasAlpha?: boolean;
  /** Image du visuel : affiche l'aperçu recadrable (glisser pour cadrer, poignée pour zoomer). */
  imageUrl?: string;
  /** Autre face du même support : permet de reprendre son cadrage. */
  otherVisual?: PanelVisual | null;
  onCopyFraming?: () => void;
  onAutoCutout?: () => void;
  autoCutoutBusy?: boolean;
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
  hasAlpha,
  imageUrl,
  otherVisual,
  onCopyFraming,
  onAutoCutout,
  autoCutoutBusy = false
}) => {
  const frame = sanitizeVisualFrame(visual);
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const scaleRef = useRef<{ dist: number; scale: number } | null>(null);
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const CW = 280;
  const CH = 150;
  const draw = imageUrl && imgDims ? computeVisualDraw(CW, CH, imgDims.w, imgDims.h, visual) : null;

  const startPan = (e: React.PointerEvent) => {
    if (!imgDims) return;
    e.preventDefault();
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* capture non disponible */
    }
    panRef.current = { x: e.clientX, y: e.clientY, ox: frame.offsetX, oy: frame.offsetY };
    const onMove = (ev: PointerEvent) => {
      const p = panRef.current;
      if (!p) return;
      const nx = clamp(p.ox + (ev.clientX - p.x) / CW, -VISUAL_OFFSET_LIMIT / 100, VISUAL_OFFSET_LIMIT / 100);
      const ny = clamp(p.oy + (ev.clientY - p.y) / CH, -VISUAL_OFFSET_LIMIT / 100, VISUAL_OFFSET_LIMIT / 100);
      onChange({ offsetX: Math.round(nx * 1000) / 1000, offsetY: Math.round(ny * 1000) / 1000 });
    };
    const onUp = () => {
      panRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startScale = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const box = previewRef.current?.getBoundingClientRect();
    if (!box) return;
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    const startDist = Math.max(8, Math.hypot(e.clientX - cx, e.clientY - cy));
    scaleRef.current = { dist: startDist, scale: frame.scale };
    const onMove = (ev: PointerEvent) => {
      const s = scaleRef.current;
      if (!s) return;
      const dist = Math.max(8, Math.hypot(ev.clientX - cx, ev.clientY - cy));
      const next = clamp(s.scale * (dist / s.dist), VISUAL_SCALE_MIN, VISUAL_SCALE_MAX);
      onChange({ scale: Math.round(next * 100) / 100 });
    };
    const onUp = () => {
      scaleRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const bleedPct = frame.fit === 'cover' ? Math.round((frame.scale - 1) * 100) : 12;
  const scalePct = Math.round(frame.scale * 100);
  const offXPct = Math.round(frame.offsetX * 100);
  const offYPct = Math.round(frame.offsetY * 100);
  const rotDeg = Math.round((frame.rotation * 180) / Math.PI);
  const edited = hasVisualEdits(visual);
  const bleedOn = frame.fit === 'cover' && Math.abs(frame.scale - 1.12) < 0.01;
  return (
    <div className="space-y-3">
      {imageUrl && (
        <div>
          <span className="text-[10px] font-semibold text-dark-400">
            Aperçu — glissez pour cadrer, poignée pour zoomer
          </span>
          <div
            ref={previewRef}
            role="application"
            aria-label="Aperçu recadrable du visuel"
            onPointerDown={startPan}
            onWheel={(e) => {
              e.preventDefault();
              const next = clamp(frame.scale * (e.deltaY < 0 ? 1.08 : 0.92), VISUAL_SCALE_MIN, VISUAL_SCALE_MAX);
              onChange({ scale: Math.round(next * 100) / 100 });
            }}
            className="relative mt-1.5 overflow-hidden rounded-xl border border-dark-700/70 bg-dark-950"
            style={{ width: CW, maxWidth: '100%', height: CH, touchAction: 'none', cursor: 'grab', background: 'repeating-conic-gradient(#1c1712 0% 25%, #241d16 0% 50%) 50% / 16px 16px' }}
          >
            <img
              src={imageUrl}
              alt=""
              draggable={false}
              onLoad={(e) => setImgDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              style={
                draw
                  ? {
                      position: 'absolute',
                      left: draw.x,
                      top: draw.y,
                      width: draw.w,
                      height: draw.h,
                      transform: `rotate(${frame.rotation}rad)`,
                      transformOrigin: 'center',
                      pointerEvents: 'none',
                      userSelect: 'none'
                    }
                  : { position: 'absolute', left: 0, top: 0, width: 2, height: 2, opacity: 0 }
              }
            />
            <button
              type="button"
              aria-label="Poignée de zoom du cadrage"
              title="Glisser pour zoomer"
              onPointerDown={startScale}
              className="absolute bottom-1 right-1 flex h-5 w-5 cursor-nwse-resize items-center justify-center rounded-md border border-gold-400/70 bg-dark-950/85 text-[10px] font-bold text-gold-400"
            >
              ⤡
            </button>
          </div>
        </div>
      )}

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

      <label className="flex items-center justify-between gap-2 text-[10px] font-semibold text-dark-400">
        <span>Fond perdu libre (0 à 15 %)</span>
        <span className="flex items-center gap-1.5">
          <input
            type="number"
            min={0}
            max={15}
            step={0.5}
            value={normalizeCustomBleed(bleedPct)}
            onChange={(e) => onChange(customBleedFrame(visual, Number(e.target.value)))}
            aria-label="Fond perdu libre en pourcentage"
            className="w-16 rounded-lg border border-dark-700/70 bg-dark-950/70 px-2 py-1 text-right font-mono text-[10px] text-dark-100 outline-none focus:border-gold-400/60"
          />
          <span>%</span>
        </span>
      </label>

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

      <div className="flex flex-wrap gap-1.5">
        {(otherVisual || onCopyFraming) && onCopyFraming && (
          <button
            type="button"
            onClick={onCopyFraming}
            title="Reprend l’ajustement, le zoom, le cadrage et la rotation de l’autre face"
            className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
          >
            Reprendre le cadrage de l’autre face
          </button>
        )}
        {imageUrl && onAutoCutout && (
          <button
            type="button"
            disabled={autoCutoutBusy}
            onClick={onAutoCutout}
            title="Analyse la transparence et recadre sur la silhouette utile"
            className="rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 py-1 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-45"
          >
            {autoCutoutBusy ? 'Détourage…' : 'Détourer automatiquement'}
          </button>
        )}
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

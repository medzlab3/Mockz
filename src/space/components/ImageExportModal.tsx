import React, { useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, X } from 'lucide-react';
import { useModalFocus } from '../../utils/useModalFocus';
import { effectiveEntitlements, qualityUnlocked } from '../../utils/plan';

type RatioId = 'paysage' | 'carre' | 'portrait' | 'story';
type QualityId = 'hd' | 'uhd' | 'max';

const RATIOS: { id: RatioId; label: string; hint: string; w: number; h: number }[] = [
  { id: 'paysage', label: 'Paysage', hint: '16:9', w: 16, h: 9 },
  { id: 'carre', label: 'Carré', hint: '1:1', w: 1, h: 1 },
  { id: 'portrait', label: 'Portrait', hint: '4:5', w: 4, h: 5 },
  { id: 'story', label: 'Story', hint: '9:16', w: 9, h: 16 }
];

const QUALITIES: { id: QualityId; label: string; hint: string; long: number }[] = [
  { id: 'hd', label: 'Full HD', hint: '1920 px', long: 1920 },
  { id: 'uhd', label: '2K', hint: '2560 px', long: 2560 },
  { id: 'max', label: '4K', hint: '3840 px', long: 3840 }
];

interface ImageExportModalProps {
  open: boolean;
  onClose: () => void;
  /** Retourne true si le fichier a été généré. */
  onExport: (opts: { width: number; height: number }) => boolean | void | Promise<boolean | void>;
}

export const ImageExportModal: React.FC<ImageExportModalProps> = ({ open, onClose, onExport }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState<RatioId>('paysage');
  const [quality, setQuality] = useState<QualityId>(() => (effectiveEntitlements().pro ? 'uhd' : 'hd'));
  const [busy, setBusy] = useState(false);
  useModalFocus(dialogRef, open, { onEscape: () => { if (!busy) onClose(); } });

  const ent = useMemo(() => effectiveEntitlements(), [open]);
  const dims = useMemo(() => {
    const r = RATIOS.find((x) => x.id === ratio) ?? RATIOS[0];
    const wanted = QUALITIES.find((x) => x.id === quality) ?? QUALITIES[0];
    const q = qualityUnlocked(wanted.long, ent) ? wanted : QUALITIES[0];
    const landscape = r.w >= r.h;
    const width = landscape ? q.long : Math.round((q.long * r.w) / r.h);
    const height = landscape ? Math.round((q.long * r.h) / r.w) : q.long;
    return { width, height };
  }, [ratio, quality, ent]);

  if (!open) return null;

  const handleExport = async () => {
    setBusy(true);
    try {
      const ok = await onExport(dims);
      if (ok !== false) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="mz-share-modal fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mzi-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="mzv-card mz-modal-card" role="document">
        <div className="mzv-head">
          <div className="mzv-head-copy">
            <span className="mz-eyebrow">Présenter</span>
            <h2 id="mzi-title">Exporter une image</h2>
            <p>
              La vue en cours, en haute définition, sans numéros ni repères d’édition. Le cadrage
              s’adapte au format choisi.
            </p>
          </div>
          <button
            type="button"
            className="mz-icon-btn mzv-close"
            onClick={() => { if (!busy) onClose(); }}
            disabled={busy}
            aria-label="Fermer"
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="mzv-body custom-scrollbar">
          <section>
            <div className="mzv-row-head">
              <span className="mzv-label">Cadrage</span>
              <span className="mzv-count">
                {dims.width} × {dims.height} px
              </span>
            </div>
            <div className="mzv-durations">
              {RATIOS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`mzv-dur${ratio === r.id ? ' is-on' : ''}`}
                  aria-pressed={ratio === r.id}
                  onClick={() => setRatio(r.id)}
                >
                  {r.label} · {r.hint}
                </button>
              ))}
            </div>
          </section>

          <section>
            <div className="mzv-row-head">
              <span className="mzv-label">Définition</span>
              <span className="mzv-count">PNG</span>
            </div>
            <div className="mzv-durations">
              {QUALITIES.map((q) => {
                const locked = !qualityUnlocked(q.long, ent);
                return (
                  <button
                    key={q.id}
                    type="button"
                    className={`mzv-dur${quality === q.id ? ' is-on' : ''}`}
                    aria-pressed={quality === q.id}
                    disabled={locked}
                    title={locked ? `${q.label} : inclus dans Mockz Pro` : undefined}
                    onClick={() => {
                      if (!locked) setQuality(q.id);
                    }}
                  >
                    {q.label} · {q.hint}
                    {locked ? ' · Pro' : ''}
                  </button>
                );
              })}
            </div>
          </section>

          <p className="text-[10.5px] leading-relaxed text-dark-400">
            <ImageIcon className="mr-1 inline h-3 w-3 text-gold-400" aria-hidden="true" />
            Le portrait, le carré et la story gardent le cadrage de l’écran sans couper la scène. La
            définition 4K convient à l’impression ; la 2K est nette pour l’écran.
          </p>
          {!ent.pro && (
            <p className="text-[10px] leading-relaxed text-dark-400">
              Offre gratuite : export Full HD avec un filigrane discret « Mockz ». Les définitions
              2K et 4K et le retrait du filigrane sont inclus dans Mockz Pro (Offre et packs).
            </p>
          )}
        </div>

        <div className="mzv-foot">
          <button type="button" className="mz-ghost-pill" onClick={onClose} disabled={busy}>
            Fermer
          </button>
          <button type="button" className="mz-primary" onClick={handleExport} disabled={busy}>
            {busy ? 'Rendu en cours…' : `Exporter en ${dims.width} × ${dims.height}`}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ImageExportModal;

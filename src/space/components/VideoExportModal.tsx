import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Film,
  Loader2,
  X
} from 'lucide-react';
import { ViewKind } from '../geometry/views';

export interface VideoPlan {
  id: string;
  label: string;
  detail?: string;
  preset?: ViewKind;
  viewId?: string;
}

interface VideoExportModalProps {
  open: boolean;
  plans: VideoPlan[];
  onClose: () => void;
  onExport: (
    plans: VideoPlan[],
    secondsPerView: number,
    onProgress: (p: number) => void
  ) => Promise<Blob>;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

function readable(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return fallback;
  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return 'Connexion impossible. Vérifiez votre réseau puis réessayez.';
  }
  return raw;
}

export const VideoExportModal: React.FC<VideoExportModalProps> = ({
  open,
  plans,
  onClose,
  onExport
}) => {
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [seconds, setSeconds] = useState(3);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);

  useEffect(() => {
    if (!open) return;
    setOrderIds(plans.map((p) => p.id));
    setSelected(new Set(plans.map((p) => p.id)));
    setSeconds(3);
    setExporting(false);
    setProgress(0);
    setError(null);
    setBlob(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exporting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, exporting, onClose]);

  const orderedPlans = useMemo(() => {
    const byId = new Map(plans.map((p) => [p.id, p]));
    const list: VideoPlan[] = [];
    for (const id of orderIds) {
      const p = byId.get(id);
      if (p) list.push(p);
    }
    for (const p of plans) {
      if (!orderIds.includes(p.id)) list.push(p);
    }
    return list;
  }, [plans, orderIds]);

  const selectedPlans = orderedPlans.filter((p) => selected.has(p.id));
  const totalSeconds = selectedPlans.length
    ? selectedPlans.length * seconds + Math.max(0, selectedPlans.length - 1) * 0.65
    : 0;

  if (!open) return null;

  const toggle = (id: string) => {
    setBlob(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...orderedPlans];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    const tmp = next[idx];
    next[idx] = next[j];
    next[j] = tmp;
    setOrderIds(next.map((p) => p.id));
  };

  const download = (b: Blob) => {
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url;
    const ext = b.type.includes('mp4') ? 'mp4' : 'webm';
    a.download = `mockz-espace-video-${Date.now()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleExport = async () => {
    if (exporting || selectedPlans.length === 0) return;
    setExporting(true);
    setProgress(0);
    setError(null);
    setBlob(null);
    try {
      const out = await onExport(selectedPlans, seconds, (p) =>
        setProgress(Math.max(0, Math.min(1, p)))
      );
      setBlob(out);
      download(out);
    } catch (err) {
      setError(readable(err, "L'export vidéo a échoué. Réessayez."));
    } finally {
      setExporting(false);
    }
  };

  const handleClose = () => {
    if (exporting) return;
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Vidéo des vues"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-dark-700/70 bg-dark-900 shadow-2xl shadow-black/60">
        <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-dark-800/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
              <Film className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
                Présentation client
              </p>
              <h2 className="text-base font-black tracking-tight text-dark-50">
                Vidéo des vues
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={exporting}
            aria-label="Fermer"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-dark-800 text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <p className="text-[11px] leading-relaxed text-dark-400">
            Pour un client qui préfère regarder plutôt que manipuler la 3D : composez un
            film avec vos vues. Chaque plan fait un léger mouvement de caméra, sans
            numéros de panneaux. L’enregistrement se fait en temps réel — gardez cet onglet
            visible pendant l’export.
          </p>

          {/* Plans */}
          <section>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-dark-400">
                Plans du film
              </span>
              <span className="text-[10px] font-semibold text-dark-300">
                {selectedPlans.length} / {orderedPlans.length} sélectionné
                {selectedPlans.length > 1 ? 's' : ''}
              </span>
            </div>
            <div className="mt-2 space-y-1.5">
              {orderedPlans.map((plan, index) => {
                const isSel = selected.has(plan.id);
                return (
                  <div
                    key={plan.id}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                      isSel
                        ? 'border-gold-400/30 bg-gold-400/[0.06]'
                        : 'border-dark-800 bg-dark-950/50'
                    }`}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isSel}
                      aria-label={`Inclure ${plan.label}`}
                      onClick={() => toggle(plan.id)}
                      className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-md border transition-colors ${
                        isSel
                          ? 'border-gold-400 bg-gold-400 text-dark-950'
                          : 'border-dark-600 bg-dark-950 text-transparent'
                      }`}
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggle(plan.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-[11px] font-bold text-dark-100">
                        {index + 1}. {plan.label}
                      </span>
                      {plan.detail && (
                        <span className="block truncate text-[10px] text-dark-400">
                          {plan.detail}
                        </span>
                      )}
                    </button>
                    <div className="flex flex-shrink-0 flex-col">
                      <button
                        type="button"
                        aria-label={`Monter ${plan.label}`}
                        onClick={() => move(index, -1)}
                        disabled={index === 0}
                        className="text-dark-400 transition-colors hover:text-gold-400 disabled:opacity-25"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Descendre ${plan.label}`}
                        onClick={() => move(index, 1)}
                        disabled={index === orderedPlans.length - 1}
                        className="text-dark-400 transition-colors hover:text-gold-400 disabled:opacity-25"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Durée par vue */}
          <section>
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-dark-400">
              Durée par vue
            </span>
            <div className="mt-2 flex items-center gap-1.5">
              {[2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={seconds === s}
                  onClick={() => {
                    setSeconds(s);
                    setBlob(null);
                  }}
                  className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                    seconds === s
                      ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                      : 'border-dark-700/70 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                  }`}
                >
                  {s} s
                </button>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-dark-400">
              Durée estimée :{' '}
              <span className="font-mono font-semibold text-dark-200">
                ≈ {Math.round(totalSeconds)} s
              </span>{' '}
              (transitions comprises) · format WebM · 960 px de large.
            </p>
          </section>

          {exporting && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-dark-800 bg-dark-950/60 px-3.5 py-3"
            >
              <div className="flex items-center justify-between text-[10px] font-semibold text-dark-200">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="h-3 w-3 animate-spin text-gold-400" />
                  Enregistrement en cours…
                </span>
                <span className="font-mono text-dark-400">{Math.round(progress * 100)} %</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-dark-800">
                <div
                  className="h-full rounded-full bg-gold-400 transition-[width] duration-300"
                  style={{ width: `${Math.max(4, progress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-red-300"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {blob && !exporting && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.08] px-3.5 py-2.5">
              <span className="flex items-center gap-2 text-[11px] font-semibold text-emerald-300">
                <Check className="h-3.5 w-3.5" />
                Vidéo exportée · {formatSize(blob.size)}
              </span>
              <button
                type="button"
                onClick={() => download(blob)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2.5 text-[10px] font-bold text-emerald-200 transition-colors hover:bg-emerald-400/20"
              >
                <Download className="h-3 w-3" />
                Télécharger
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-shrink-0 items-center justify-end gap-2 border-t border-dark-800/80 px-5 py-4">
          <button
            type="button"
            onClick={handleClose}
            disabled={exporting}
            className="h-10 rounded-xl border border-dark-700/70 px-4 text-xs font-semibold text-dark-200 transition-colors hover:border-dark-500 hover:text-dark-50 disabled:opacity-40"
          >
            Fermer
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting || selectedPlans.length === 0}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-gold-400 px-5 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95 disabled:cursor-default disabled:opacity-50"
          >
            {exporting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Export…
              </>
            ) : (
              <>
                <Film className="h-3.5 w-3.5" />
                Exporter la vidéo
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default VideoExportModal;

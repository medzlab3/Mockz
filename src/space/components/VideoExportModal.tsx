import React, { useEffect, useMemo, useState, useRef } from 'react';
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
import { DRONE_TOTAL_SECONDS } from '../geometry/drone';
import { IMMERSION_TOTAL_SECONDS } from '../geometry/immersion';
import { useModalFocus } from '../../utils/useModalFocus';
import { effectiveEntitlements } from '../../utils/plan';
import {
  VIDEO_FORMAT_LABELS,
  VIDEO_ORIENTATION_LABELS,
  VIDEO_RESOLUTION_LABELS,
  VideoExportOptions,
  VideoFormat,
  VideoOrientation,
  VideoResolution,
  isVideoFormatSupported,
  videoDimensions
} from '../video/exportSettings';

export interface VideoPlan {
  id: string;
  label: string;
  detail?: string;
  preset?: ViewKind;
  viewId?: string;
  /** Vol drone cinématique continu (orbite 360°, entrée, côté, vue d'ensemble). */
  drone?: boolean;
  /** Vol immersion bas (≈ 1,9 m) entre les éléments de l'espace sélectionné. */
  immersion?: boolean;
  /** Vue POV suivant le parcours : hauteur, vitesse, champ de vision et regard réglés dans le parcours. */
  tour?: boolean;
  /** Durée réglée dans les réglages des vols (secondes). */
  durationSec?: number;
}

interface VideoExportModalProps {
  open: boolean;
  plans: VideoPlan[];
  onClose: () => void;
  onExport: (
    plans: VideoPlan[],
    secondsPerView: number,
    onProgress: (p: number) => void,
    options: VideoExportOptions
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
  const [format, setFormat] = useState<VideoFormat>('mp4');
  const [orientation, setOrientation] = useState<VideoOrientation>('landscape');
  const [resolution, setResolution] = useState<VideoResolution>('1080');
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragId, setDragId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, open);

  const [error, setError] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const mp4Supported = useMemo(() => isVideoFormatSupported('mp4'), []);

  useEffect(() => {
    if (!open) return;
    setOrderIds(plans.map((p) => p.id));
    // Sélection courte par défaut : les trois premières vues simples.
    // Les vols longs (drone, immersion, parcours) restent à cocher.
    const simple = plans.filter((p) => !p.drone && !p.immersion && !p.tour);
    const picks = (simple.length > 0 ? simple : plans).slice(0, 3).map((p) => p.id);
    setSelected(new Set(picks));
    setSeconds(3);
    setFormat(mp4Supported ? 'mp4' : 'webm');
    setOrientation('landscape');
    setResolution('1080');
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
  const effectiveOptions: VideoExportOptions = {
    format: format === 'mp4' && mp4Supported ? 'mp4' : 'webm',
    orientation,
    resolution
  };
  const dims = videoDimensions(effectiveOptions);
  const exportLabel = `${VIDEO_FORMAT_LABELS[effectiveOptions.format]} · ${dims.width} × ${dims.height} px`;
  const dronePlan = selectedPlans.find((p) => p.drone);
  const immersionPlan = selectedPlans.find((p) => p.immersion);
  const tourPlan = selectedPlans.find((p) => p.tour);
  const droneSec = dronePlan?.durationSec ?? DRONE_TOTAL_SECONDS;
  const immersionSec = immersionPlan?.durationSec ?? IMMERSION_TOTAL_SECONDS;
  const tourSec = tourPlan?.durationSec ?? 0;
  const totalSeconds = selectedPlans.length
    ? selectedPlans.reduce(
        (sum, p) =>
          sum +
          (p.drone
            ? p.durationSec ?? DRONE_TOTAL_SECONDS
            : p.immersion
              ? p.durationSec ?? IMMERSION_TOTAL_SECONDS
              : p.tour
                ? p.durationSec ?? 0
                : seconds),
        0
      ) +
      Math.max(0, selectedPlans.length - 1) * 0.65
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

  // Glisser-déposer : on insère la vue tirée juste avant la vue survolée.
  const reorderBefore = (fromId: string, beforeId: string) => {
    if (fromId === beforeId) return;
    const ids = orderedPlans.map((p) => p.id);
    const from = ids.indexOf(fromId);
    const to = ids.indexOf(beforeId);
    if (from < 0 || to < 0) return;
    ids.splice(from, 1);
    ids.splice(ids.indexOf(beforeId), 0, fromId);
    setOrderIds(ids);
    setBlob(null);
  };

  const download = (b: Blob) => {
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url;
    const ext = b.type.includes('mp4') ? 'mp4' : 'webm';
    a.download = `mockz-espace-${dims.width}x${dims.height}-${Date.now()}.${ext}`;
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
        setProgress(Math.max(0, Math.min(1, p))),
        effectiveOptions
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
      className="mz-share-modal fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Exporter une vidéo"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="mzv-card mz-modal-card" role="document">
        <div className="mzv-head">
          <div className="mzv-head-copy">
            <span className="mz-eyebrow">Présenter</span>
            <h2>Exporter une vidéo</h2>
            <p>
              Choisissez les vues du film et leur ordre. La vue drone et le parcours POV sont des
              mouvements complets.
            </p>
          </div>
          <button
            type="button"
            className="mz-icon-btn mzv-close"
            onClick={handleClose}
            disabled={exporting}
            aria-label="Fermer"
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="mzv-body custom-scrollbar">
          <section>
            <div className="mzv-row-head">
              <span className="mzv-label">Vues du film</span>
              <span className="mzv-count">
                {selectedPlans.length} / {orderedPlans.length} sélectionnée
                {selectedPlans.length > 1 ? 's' : ''}
              </span>
            </div>
            <div className="mzv-plans">
              {orderedPlans.map((plan, index) => {
                const isSel = selected.has(plan.id);
                return (
                  <div
                    key={plan.id}
                    className={`mzv-plan${isSel ? ' is-on' : ''}${dragId === plan.id ? ' is-dragging' : ''}`}
                    draggable={!exporting}
                    onDragStart={(e) => {
                      setDragId(plan.id);
                      e.dataTransfer.effectAllowed = 'move';
                      try {
                        e.dataTransfer.setData('text/plain', plan.id);
                      } catch {
                        /* ignore */
                      }
                    }}
                    onDragOver={(e) => {
                      if (!dragId || dragId === plan.id) return;
                      e.preventDefault();
                      reorderBefore(dragId, plan.id);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragId(null);
                    }}
                    onDragEnd={() => setDragId(null)}
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isSel}
                      aria-label={`Inclure ${plan.label}`}
                      onClick={() => toggle(plan.id)}
                      className="mzv-check"
                    >
                      <Check aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggle(plan.id)}
                      className="mzv-plan-main"
                    >
                      <span className="mzv-plan-index" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="mzv-plan-copy">
                        <strong>{plan.label}</strong>
                        {plan.detail && <span>{plan.detail}</span>}
                      </span>
                    </button>
                    <div className="mzv-order">
                      <button
                        type="button"
                        aria-label={`Monter ${plan.label}`}
                        onClick={() => move(index, -1)}
                        disabled={index === 0}
                      >
                        <ChevronUp aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Descendre ${plan.label}`}
                        onClick={() => move(index, 1)}
                        disabled={index === orderedPlans.length - 1}
                      >
                        <ChevronDown aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <div className="mzv-row-head">
              <span className="mzv-label">Format et cadrage</span>
              <span className="mzv-count">{exportLabel}</span>
            </div>
            <div className="mzv-durations" role="group" aria-label="Format vidéo">
              <button
                type="button"
                aria-pressed={effectiveOptions.format === 'mp4'}
                onClick={() => {
                  setFormat('mp4');
                  setBlob(null);
                }}
                disabled={!mp4Supported || exporting}
                title={
                  mp4Supported
                    ? 'MP4 H.264, lisible partout (ordinateur, mobile, réseaux sociaux)'
                    : 'MP4 non pris en charge par ce navigateur'
                }
                className={`mzv-dur${effectiveOptions.format === 'mp4' ? ' is-on' : ''}`}
              >
                MP4
              </button>
              <button
                type="button"
                aria-pressed={effectiveOptions.format === 'webm'}
                onClick={() => {
                  setFormat('webm');
                  setBlob(null);
                }}
                disabled={exporting}
                title="WebM VP9, format ouvert pour le web"
                className={`mzv-dur${effectiveOptions.format === 'webm' ? ' is-on' : ''}`}
              >
                WebM
              </button>
            </div>
            <div className="mzv-row-head mzv-format-row">
              <span className="mzv-label">Cadrage</span>
              <span className="mzv-count">{VIDEO_ORIENTATION_LABELS[orientation]}</span>
            </div>
            <div className="mzv-durations" role="group" aria-label="Cadrage de la vidéo">
              {(['landscape', 'portrait'] as VideoOrientation[]).map((o) => (
                <button
                  key={o}
                  type="button"
                  aria-pressed={orientation === o}
                  onClick={() => {
                    setOrientation(o);
                    setBlob(null);
                  }}
                  disabled={exporting}
                  className={`mzv-dur${orientation === o ? ' is-on' : ''}`}
                >
                  {VIDEO_ORIENTATION_LABELS[o]}
                </button>
              ))}
            </div>
            <div className="mzv-row-head mzv-format-row">
              <span className="mzv-label">Résolution</span>
              <span className="mzv-count">
                {dims.width} × {dims.height} px
              </span>
            </div>
            <div className="mzv-durations" role="group" aria-label="Résolution de la vidéo">
              {(['720', '1080', '1440'] as VideoResolution[]).map((r) => {
                const locked = r === '1440' && !effectiveEntitlements().pro;
                return (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={resolution === r}
                    title={locked ? '2K 1440p : inclus dans Mockz Pro' : undefined}
                    onClick={() => {
                      if (locked) return;
                      setResolution(r);
                      setBlob(null);
                    }}
                    disabled={exporting || locked}
                    className={`mzv-dur${resolution === r ? ' is-on' : ''}`}
                  >
                    {VIDEO_RESOLUTION_LABELS[r]}
                    {locked ? ' · Pro' : ''}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
              {effectiveOptions.format === 'mp4'
                ? 'Le MP4 se lit partout. Le portrait 9:16 convient aux réseaux sociaux.'
                : 'Le WebM convient au web. Choisissez MP4 pour un fichier lisible partout.'}{' '}
              Le 1080p est net au partage, la 1440p pour les grands écrans.
            </p>
            {!mp4Supported && (
              <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                MP4 n’est pas disponible dans ce navigateur : l’export bascule automatiquement en
                WebM.
              </p>
            )}
          </section>

          <section>
            <div className="mzv-row-head">
              <span className="mzv-label">Durée par vue</span>
              <span className="mzv-count">≈ {Math.round(totalSeconds)} s au total</span>
            </div>
            <div className="mzv-durations" role="group" aria-label="Durée par vue">
              {[2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={seconds === s}
                  onClick={() => {
                    setSeconds(s);
                    setBlob(null);
                  }}
                  className={`mzv-dur${seconds === s ? ' is-on' : ''}`}
                >
                  {s} s
                </button>
              ))}
            </div>
            {selectedPlans.some((p) => p.drone) && (
              <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
                Le vol drone dure {Math.round(droneSec)} s : orbite 360° autour de l’espace
                sélectionné, travelling depuis l’entrée jusqu’au fond, travelling latéral le long
                du côté puis vue d’ensemble. Durée, élévation et distance se règlent dans les
                réglages des vols (Présenter ou bouton pendant la vue).
              </p>
            )}
            {selectedPlans.some((p) => p.immersion) && (
              <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
                La vue immersion dure {Math.round(immersionSec)} s : vol bas à l’intérieur de
                l’espace sélectionné, qui passe entre les éléments. Hauteur, marge, regard, sens
                et durée se règlent dans les réglages des vols.
              </p>
            )}
            {selectedPlans.some((p) => p.tour) && (
              <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
                Le parcours POV dure {Math.round(tourSec)} s : la caméra part du premier point de
                passage, marque les pauses et suit le tracé jusqu’au dernier point. Hauteur, vitesse,
                champ de vision et regard se règlent dans les réglages du parcours POV.
              </p>
            )}
            <details className="mzv-adv">
              <summary>Options techniques</summary>
              <p>
                {exportLabel} · 30 images par seconde. En MP4, chaque image est rendue une à une :
                le résultat reste régulier même sur un portable. En WebM, l’enregistrement se fait
                en direct : gardez cet onglet visible.
              </p>
            </details>
          </section>

          {exporting && (
            <div role="status" aria-live="polite" className="mzv-progress">
              <div className="mzv-progress-head">
                <span>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  Export en cours…
                </span>
                <b>{Math.round(progress * 100)} %</b>
              </div>
              <div className="mzv-bar">
                <span style={{ width: `${Math.max(4, progress * 100)}%` }} />
              </div>
              <p>Ne fermez pas cet onglet avant la fin.</p>
            </div>
          )}

          {error && (
            <div role="alert" className="mzv-alert">
              <AlertTriangle aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {blob && !exporting && (
            <div className="mzv-success">
              <span>
                <Check aria-hidden="true" />
                Vidéo exportée · {VIDEO_FORMAT_LABELS[effectiveOptions.format]} · {dims.width} ×{' '}
                {dims.height} · {formatSize(blob.size)}
              </span>
              <button type="button" className="mz-ghost-pill" onClick={() => download(blob)}>
                <Download aria-hidden="true" />
                Télécharger
              </button>
            </div>
          )}
        </div>

        <div className="mzv-foot">
          <button
            type="button"
            className="mz-ghost-pill"
            onClick={handleClose}
            disabled={exporting}
          >
            Fermer
          </button>
          <button
            type="button"
            className="mz-primary"
            onClick={() => {
              void handleExport();
            }}
            disabled={exporting || selectedPlans.length === 0}
          >
            {exporting ? (
              <>
                <Loader2 className="animate-spin" aria-hidden="true" />
                Export…
              </>
            ) : (
              <>
                <Film aria-hidden="true" />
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

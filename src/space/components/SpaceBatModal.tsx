import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Send,
  X
} from 'lucide-react';
import {
  SpaceBatApproval,
  SpaceSnapshot
} from '../types';
import { resolveVenue } from '../geometry/room';
import { totalSnapshotPanels } from '../cloud/snapshot';
import { formatDateTime } from '../utils/format';

interface SpaceBatModalProps {
  open: boolean;
  snapshot: SpaceSnapshot;
  version: number;
  publishedAt?: string;
  approval: SpaceBatApproval | null;
  onSubmit: (name: string, notes: string) => Promise<void>;
  onClose: () => void;
}

const SHAPE_LABEL: Record<string, string> = {
  rect: 'Rectangle',
  square: 'Carré',
  circle: 'Cercle'
};

const WALL_LABEL: Record<string, string> = {
  n: 'Fond',
  s: 'Façade',
  w: 'Gauche',
  e: 'Droite',
  circle: 'Mur circulaire'
};

export const SpaceBatModal: React.FC<SpaceBatModalProps> = ({
  open,
  snapshot,
  version,
  publishedAt,
  approval,
  onSubmit,
  onClose
}) => {
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitting(false);
    setAccepted(false);
  }, [open, version]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const rv = resolveVenue(snapshot.venue);
  const panels = totalSnapshotPanels(snapshot);
  const stands = snapshot.stands?.length ?? 0;
  const wallRuns = snapshot.runs.filter((r) => r.panels.length > 0);
  const dims =
    snapshot.venue.shape === 'circle'
      ? `Ø ${(rv.radius * 2).toFixed(2).replace('.', ',')} m`
      : `${rv.width.toFixed(2).replace('.', ',')} × ${rv.depth.toFixed(2).replace('.', ',')} m`;

  const hasCurrentApproval = !!approval && approval.version === version;

  const handleSubmit = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Indiquez votre nom pour valider le bon à tirer.');
      return;
    }
    if (!accepted) {
      setError('Cochez la case de confirmation avant de valider.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(cleanName, notes.trim());
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Impossible d’enregistrer la validation. Réessayez.'
      );
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Bon à tirer"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="custom-scrollbar max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-dark-700/70 bg-dark-900 shadow-2xl shadow-black/60">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-dark-800/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
              <FileCheck2 className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
                Validation client
              </p>
              <h2 className="text-base font-black tracking-tight text-dark-50">Bon à tirer</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fermer"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-dark-800 text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {hasCurrentApproval && approval ? (
          /* ── Reçu de validation ── */
          <div className="px-5 py-6 text-center sm:px-7">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-gold-400/40 bg-gold-400/10">
              <CheckCircle2 className="h-8 w-8 text-gold-400" />
            </div>
            <h3 className="mt-4 text-xl font-black tracking-tight text-dark-50">
              Bon à tirer validé
            </h3>
            <p className="mx-auto mt-1.5 max-w-sm text-[11px] leading-relaxed text-dark-400">
              Votre validation a bien été enregistrée. Le studio en est informé et peut lancer la
              production de l’espace « {snapshot.name} ».
            </p>

            <div className="mt-5 rounded-2xl border border-dark-800 bg-dark-950/60 p-4 text-left">
              <dl className="space-y-2.5 text-[11px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-dark-400">Validé par</dt>
                  <dd className="font-semibold text-dark-100">{approval.name}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-dark-400">Date</dt>
                  <dd className="font-semibold text-dark-100">
                    {formatDateTime(approval.approvedAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-dark-400">Version</dt>
                  <dd className="font-mono font-semibold text-gold-400">v{approval.version}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-dark-400">Espace</dt>
                  <dd className="font-semibold text-dark-100">
                    {SHAPE_LABEL[snapshot.venue.shape] ?? snapshot.venue.shape} ·{' '}
                    {rv.area.toFixed(1).replace('.', ',')} m²
                  </dd>
                </div>
              </dl>
              {approval.notes && (
                <div className="mt-3 border-t border-dark-800/80 pt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-dark-400">
                    Notes
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-dark-200">
                    {approval.notes}
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gold-400 px-6 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-colors hover:bg-gold-300"
            >
              <Check className="h-3.5 w-3.5" />
              Fermer
            </button>
          </div>
        ) : (
          /* ── Formulaire de validation ── */
          <div className="px-5 py-5 sm:px-7">
            {approval && approval.version !== version && (
              <div className="mb-4 rounded-xl border border-gold-400/25 bg-gold-400/[0.07] px-3.5 py-2.5 text-[11px] leading-relaxed text-dark-200">
                Une nouvelle version (v{version}) a été publiée depuis votre validation de la
                version v{approval.version}. Merci de la valider à nouveau si elle vous convient.
              </div>
            )}

            {/* Résumé de l'espace */}
            <div className="rounded-2xl border border-dark-800 bg-dark-950/50">
              <div className="flex items-center justify-between border-b border-dark-800/80 px-4 py-2.5">
                <span className="text-[11px] font-bold text-dark-100">{snapshot.name}</span>
                <span className="flex items-center gap-1.5 font-mono text-[10px] text-gold-400">
                  <ClipboardCheck className="h-3 w-3" />v{version}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 px-4 py-3.5 text-[11px]">
                <div>
                  <dt className="text-[10px] text-dark-400">Espace</dt>
                  <dd className="mt-0.5 font-semibold text-dark-100">
                    {SHAPE_LABEL[snapshot.venue.shape] ?? snapshot.venue.shape}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-dark-400">Surface</dt>
                  <dd className="mt-0.5 font-semibold text-dark-100">
                    {rv.area.toFixed(1).replace('.', ',')} m² · {dims}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-dark-400">Panneaux</dt>
                  <dd className="mt-0.5 font-semibold text-dark-100">
                    {panels} panneau{panels > 1 ? 'x' : ''}
                    {wallRuns.length > 0
                      ? ` · ${wallRuns
                          .map((r) => WALL_LABEL[r.wall] ?? r.wall)
                          .join(', ')}`
                      : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-dark-400">Entrées</dt>
                  <dd className="mt-0.5 font-semibold text-dark-100">
                    {snapshot.venue.doors.length} entrée{snapshot.venue.doors.length > 1 ? 's' : ''}
                    {stands > 0 ? ` · ${stands} stand${stands > 1 ? 's' : ''}` : ''}
                  </dd>
                </div>
                {publishedAt && (
                  <div className="col-span-2">
                    <dt className="text-[10px] text-dark-400">Publié le</dt>
                    <dd className="mt-0.5 font-semibold text-dark-100">
                      {formatDateTime(publishedAt)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="text-[11px] font-semibold text-dark-300">
                  Votre nom <span className="text-gold-400">*</span>
                </span>
                <input
                  type="text"
                  value={name}
                  maxLength={60}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Prénom et nom"
                  className="mt-1.5 w-full rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2.5 text-sm font-semibold text-dark-50 outline-none transition-colors placeholder:font-normal placeholder:text-dark-500 focus:border-gold-400/60"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-dark-300">
                  Notes ou réserves (optionnel)
                </span>
                <textarea
                  value={notes}
                  maxLength={800}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder="Précisions pour l’impression, réserves éventuelles…"
                  className="mt-1.5 w-full resize-none rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2.5 text-xs leading-relaxed text-dark-100 outline-none transition-colors placeholder:text-dark-500 focus:border-gold-400/60"
                />
              </label>
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-dark-800 bg-dark-950/40 px-3.5 py-3">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 flex-shrink-0 accent-[#ffc300]"
              />
              <span className="text-[11px] leading-relaxed text-dark-300">
                Je confirme que cette maquette numérique (version v{version}) correspond à mes
                attentes et j’autorise le studio à lancer la production.
              </span>
            </label>

            {error && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-[11px] font-medium text-red-300"
              >
                {error}
              </p>
            )}

            <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-dark-700/70 px-4 text-xs font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100 disabled:opacity-40"
              >
                Plus tard
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gold-400 px-5 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95 disabled:cursor-default disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-dark-950/30 border-t-dark-950" />
                    Envoi…
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    Valider le bon à tirer
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SpaceBatModal;

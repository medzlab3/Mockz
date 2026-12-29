import React, { useEffect, useId, useState, useRef } from 'react';
import { Check, CheckCircle2, ClipboardCheck, FileCheck2, Send, X } from 'lucide-react';
import { tr, Lang } from '../../i18n';
import { SpaceBatApproval, SpaceSnapshot } from '../types';
import { resolveVenue } from '../geometry/room';
import { getWallLabel } from './uiStyles';
import { totalSnapshotPanels } from '../cloud/snapshot';
import { formatDateTime } from '../utils/format';
import { useModalFocus } from '../../utils/useModalFocus';

interface SpaceBatModalProps {
  lang?: Lang;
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
  circle: 'Cercle',
  polygon: 'Polygone'
};

export const SpaceBatModal: React.FC<SpaceBatModalProps> = ({
  open,
  snapshot,
  version,
  publishedAt,
  approval,
  onSubmit,
  lang = 'fr',
  onClose
}) => {
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, open);

  const nameId = useId();
  const notesId = useId();
  const acceptId = useId();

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
      className="bat-backdrop"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Bon à tirer"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="bat-card">
        <div className="bat-head">
          <div className="bat-head-copy">
            <span className="bat-head-icon" aria-hidden="true">
              <FileCheck2 />
            </span>
            <div>
              <span className="mz-eyebrow">Validation client</span>
              <h2>{tr(lang, 'Bon à tirer')}</h2>
            </div>
          </div>
          <button
            type="button"
            className="mz-icon-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fermer"
          >
            <X aria-hidden="true" />
          </button>
        </div>

        {hasCurrentApproval && approval ? (
          <div className="bat-receipt">
            <span className="bat-receipt-icon" aria-hidden="true">
              <CheckCircle2 />
            </span>
            <h3>{tr(lang, 'Bon à tirer validé')}</h3>
            <p>
              Votre validation est enregistrée. Le studio est informé et peut lancer la production
              de l’espace « {snapshot.name} ».
            </p>

            <div className="bat-summary bat-receipt-summary">
              <dl>
                <div>
                  <dt>Validé par</dt>
                  <dd>{approval.name}</dd>
                </div>
                <div>
                  <dt>Date</dt>
                  <dd>{formatDateTime(approval.approvedAt)}</dd>
                </div>
                <div>
                  <dt>{tr(lang, 'Version')}</dt>
                  <dd className="bat-version">v{approval.version}</dd>
                </div>
                <div>
                  <dt>Espace</dt>
                  <dd>
                    {SHAPE_LABEL[snapshot.venue.shape] ?? snapshot.venue.shape} ·{' '}
                    {rv.area.toFixed(1).replace('.', ',')} m²
                  </dd>
                </div>
              </dl>
              {approval.notes && (
                <div className="bat-notes">
                  <span>{tr(lang, 'Notes')}</span>
                  <p>{approval.notes}</p>
                </div>
              )}
            </div>

            <button type="button" onClick={onClose} className="mz-primary bat-receipt-btn">
              <Check aria-hidden="true" />
              {tr(lang, 'Fermer')}
            </button>
          </div>
        ) : (
          <>
            <div className="bat-body custom-scrollbar">
              {approval && approval.version !== version && (
                <div className="bat-alert is-info">
                  Une nouvelle version (v{version}) a été publiée depuis votre validation de la
                  version v{approval.version}. Merci de la valider à nouveau si elle vous convient.
                </div>
              )}

              <div className="bat-summary">
                <div className="bat-summary-head">
                  <strong>{snapshot.name}</strong>
                  <span>
                    <ClipboardCheck aria-hidden="true" />v{version}
                  </span>
                </div>
                <dl className="bat-grid">
                  <div>
                    <dt>Espace</dt>
                    <dd>{SHAPE_LABEL[snapshot.venue.shape] ?? snapshot.venue.shape}</dd>
                  </div>
                  <div>
                    <dt>Surface</dt>
                    <dd>
                      {rv.area.toFixed(1).replace('.', ',')} m² · {dims}
                    </dd>
                  </div>
                  <div>
                    <dt>Panneaux</dt>
                    <dd>
                      {panels} panneau{panels > 1 ? 'x' : ''}
                      {wallRuns.length > 0
                        ? ` · ${wallRuns.map((r) => getWallLabel(r.wall)).join(', ')}`
                        : ''}
                    </dd>
                  </div>
                  <div>
                    <dt>Entrées</dt>
                    <dd>
                      {snapshot.venue.doors.length} entrée
                      {snapshot.venue.doors.length > 1 ? 's' : ''}
                      {stands > 0 ? ` · ${stands} stand${stands > 1 ? 's' : ''}` : ''}
                    </dd>
                  </div>
                  {publishedAt && (
                    <div className="bat-span">
                      <dt>Publié le</dt>
                      <dd>{formatDateTime(publishedAt)}</dd>
                    </div>
                  )}
                </dl>
              </div>

              <label className="bat-field" htmlFor={nameId}>
                <span>
                  Votre nom <b>*</b>
                </span>
                <input
                  id={nameId}
                  type="text"
                  value={name}
                  maxLength={60}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Prénom et nom"
                />
              </label>

              <label className="bat-field" htmlFor={notesId}>
                <span>{tr(lang, 'Notes ou réserves (optionnel)')}</span>
                <textarea
                  id={notesId}
                  value={notes}
                  maxLength={800}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder="Précisions pour l’impression, réserves éventuelles…"
                />
              </label>

              <label className="bat-check" htmlFor={acceptId}>
                <input
                  id={acceptId}
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                  aria-label={`Confirmer la version v${version} et autoriser la production`}
                />
                <span>
                  Je confirme que cette maquette numérique (version v{version}) correspond à mes
                  attentes et j’autorise le studio à lancer la production.
                </span>
              </label>

              {error && (
                <p role="alert" className="bat-alert is-error">
                  {error}
                </p>
              )}
            </div>

            <div className="bat-foot">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="mz-ghost-pill"
              >
                Plus tard
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleSubmit();
                }}
                disabled={submitting}
                className="mz-primary"
              >
                {submitting ? (
                  <>
                    <span className="bat-spin" aria-hidden="true" />
                    Envoi…
                  </>
                ) : (
                  <>
                    <Send aria-hidden="true" />
                    {tr(lang, 'Valider le bon à tirer')}
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default SpaceBatModal;

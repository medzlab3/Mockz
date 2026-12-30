import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Download, RefreshCw, X, Copy, AlertTriangle } from 'lucide-react';
import { listSpaceProjects, loadDraft } from '../space/state/projectStore';
import { loadShare } from '../space/cloud/share';
import { buildClientShareUrl } from '../space/cloud/snapshot';
import { CLIENT_STEPS } from '../space/shareLink';
import {
  buildFeedbackCsv,
  buildFeedbackRows,
  feedbackCounts,
  feedbackCsvFilename,
  filterFeedbackRows,
  type FeedbackFilter,
  type FeedbackRow,
  type FeedbackCsvKind
} from '../space/feedbackCenter';
import { reminderText } from '../space/reminders';
import { formatConsentLine } from '../space/consent';
import { formatDateTime } from '../space/utils/format';
import { useModalFocus } from '../utils/useModalFocus';

interface FeedbackCenterModalProps {
  open: boolean;
  onClose: () => void;
}

function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  try {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch {
    /* ignore */
  }
}

/** Tableau de bord multi-projets des retours clients : commentaires, votes, validations, relances, CSV. */
export const FeedbackCenterModal: React.FC<FeedbackCenterModalProps> = ({ open, onClose }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, open, { onEscape: onClose });
  const [rows, setRows] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FeedbackFilter>('all');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const inputs: Parameters<typeof buildFeedbackRows>[0] = [];
      for (const summary of listSpaceProjects()) {
        const draft = loadDraft(summary.id);
        const ref = draft?.share;
        if (!ref?.shareId) continue;
        try {
          const sh = await loadShare(ref.shareId);
          if (!sh) continue;
          inputs.push({
            projectId: summary.id,
            projectName: draft?.name || summary.name || 'Espace',
            clientName: draft?.clientName || summary.clientName || '',
            share: sh
          });
        } catch {
          /* lien indisponible : ignoré */
        }
      }
      setRows(buildFeedbackRows(inputs));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setNotice('');
    void load();
  }, [open, load]);

  const counts = useMemo(() => feedbackCounts(rows), [rows]);
  const visible = useMemo(() => filterFeedbackRows(rows, filter), [rows, filter]);

  const exportCsv = (kind: FeedbackCsvKind) => {
    const csv = buildFeedbackCsv(rows, kind);
    downloadText(feedbackCsvFilename('mockz-retours', kind), csv);
    setNotice(`Export CSV généré : ${feedbackCsvFilename('mockz-retours', kind)}`);
  };

  const copyReminder = async (row: FeedbackRow) => {
    const text = reminderText({
      projectName: row.projectName,
      clientName: row.clientName,
      linkUrl: buildClientShareUrl(window.location.origin, window.location.pathname, row.shareId),
      state: row.reminder
    });
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`Relance copiée pour « ${row.projectName} ».`);
    } catch {
      setNotice(text);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Retours clients"
        tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-dark-700/70 bg-dark-900 shadow-2xl shadow-black/60"
      >
        <div className="flex items-center justify-between gap-3 border-b border-dark-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-dark-50">Retours clients</h2>
              <p className="text-[10px] text-dark-400">
                {counts.rows} projet{counts.rows > 1 ? 's' : ''} publié{counts.rows > 1 ? 's' : ''} ·{' '}
                {counts.openComments} commentaire{counts.openComments > 1 ? 's' : ''} à traiter ·{' '}
                {counts.totalVotes} vote{counts.totalVotes > 1 ? 's' : ''} · {counts.totalValidations}{' '}
                validation{counts.totalValidations > 1 ? 's' : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              aria-label="Actualiser les retours"
              title="Actualiser"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-dark-700/70 text-dark-400 transition-colors hover:text-gold-400 disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-dark-700/70 text-dark-400 transition-colors hover:border-dark-500 hover:text-dark-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-dark-800 px-5 py-3">
          {(
            [
              ['all', `Tous (${rows.length})`],
              ['todo', `À traiter (${filterFeedbackRows(rows, 'todo').length})`],
              ['done', 'Terminés']
            ] as Array<[FeedbackFilter, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={`h-8 rounded-lg border px-2.5 text-[10px] font-semibold transition-colors ${
                filter === id
                  ? 'border-gold-400/60 bg-gold-400/15 text-gold-300'
                  : 'border-dark-700/70 text-dark-300 hover:border-dark-500 hover:text-dark-100'
              }`}
            >
              {label}
            </button>
          ))}
          <span className="ml-auto flex flex-wrap gap-1.5">
            {(
              [
                ['comments', 'Commentaires CSV'],
                ['votes', 'Votes CSV'],
                ['validations', 'Validations CSV']
              ] as Array<[FeedbackCsvKind, string]>
            ).map(([kind, label]) => (
              <button
                key={kind}
                type="button"
                onClick={() => exportCsv(kind)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-dark-700/70 px-2.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                {label}
              </button>
            ))}
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {error && (
            <p role="alert" className="mb-3 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="mb-3 rounded-xl border border-gold-400/30 bg-gold-400/10 px-3 py-2 text-[10px] text-gold-300">
              {notice}
            </p>
          )}
          {loading && rows.length === 0 ? (
            <p className="py-10 text-center text-[11px] text-dark-400">Chargement des retours…</p>
          ) : visible.length === 0 ? (
            <p className="py-10 text-center text-[11px] text-dark-400">
              {rows.length === 0
                ? 'Aucun projet publié pour le moment. Publiez un lien client pour suivre ses retours ici.'
                : 'Aucun retour pour ce filtre.'}
            </p>
          ) : (
            <div className="space-y-3">
              {visible.map((row) => (
                <article key={row.shareId} className="rounded-2xl border border-dark-800 bg-dark-950/50 p-4">
                  <header className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-[12px] font-bold text-dark-50">{row.projectName}</h3>
                      <p className="text-[10px] text-dark-400">
                        {row.clientName || 'Client'} · version {row.version} · publié le{' '}
                        {formatDateTime(row.publishedAt)} · {row.comments.length} commentaire
                        {row.comments.length > 1 ? 's' : ''} ({row.openComments} à traiter) ·{' '}
                        {row.votes.length} vote{row.votes.length > 1 ? 's' : ''} ·{' '}
                        {row.validations.length} validation{row.validations.length > 1 ? 's' : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {row.reminder.needsReminder && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold text-amber-300">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {row.reminder.reasons.join(' · ')}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void copyReminder(row)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-dark-700/70 px-2 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        Relance
                      </button>
                    </div>
                  </header>

                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-dark-500">
                        Commentaires
                      </p>
                      {row.comments.length === 0 ? (
                        <p className="mt-1 text-[10px] text-dark-500">Aucun commentaire.</p>
                      ) : (
                        <ul className="mt-1 space-y-1">
                          {row.comments.slice(0, 6).map((c) => (
                            <li key={c.id} className="rounded-lg border border-dark-800 px-2 py-1.5 text-[10px] text-dark-300">
                              <span className="font-semibold text-dark-100">{c.author}</span>{' '}
                              <span className="text-dark-500">· {formatDateTime(c.createdAt)}</span>
                              {c.resolved && (
                                <span className="ml-1 rounded border border-emerald-400/30 px-1 text-[9px] text-emerald-300">
                                  résolu
                                </span>
                              )}
                              <p className="mt-0.5 leading-relaxed">{c.text}</p>
                              {c.replies && c.replies.length > 0 && (
                                <p className="mt-0.5 text-[9px] text-dark-500">
                                  {c.replies.length} réponse{c.replies.length > 1 ? 's' : ''}
                                </p>
                              )}
                            </li>
                          ))}
                          {row.comments.length > 6 && (
                            <li className="text-[9px] text-dark-500">+{row.comments.length - 6} autres…</li>
                          )}
                        </ul>
                      )}
                    </div>
                    <div className="space-y-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-dark-500">
                          Votes et tendances
                        </p>
                        {row.variants.length === 0 && row.votes.length === 0 ? (
                          <p className="mt-1 text-[10px] text-dark-500">Aucune variante votée.</p>
                        ) : (
                          <ul className="mt-1 space-y-1 text-[10px] text-dark-300">
                            {row.variants.map((v) => {
                              const trend = row.trends.find((t) => t.variantId === v.id);
                              const count = row.votes.filter((x) => x.variantId === v.id).length;
                              return (
                                <li key={v.id} className="flex items-center justify-between gap-2">
                                  <span className="truncate">{v.name}</span>
                                  <span className="font-mono text-dark-200">
                                    {count} voix · {trend?.history.length ?? 0} événement
                                    {(trend?.history.length ?? 0) > 1 ? 's' : ''}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        {row.voteLog.length > 0 && (
                          <p className="mt-1 text-[9px] text-dark-500">
                            Dernier vote : {row.voteLog[row.voteLog.length - 1].author} ·{' '}
                            {formatDateTime(row.voteLog[row.voteLog.length - 1].at)}
                          </p>
                        )}
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-dark-500">
                          Validations et consentement
                        </p>
                        {row.validations.length === 0 && !row.consent ? (
                          <p className="mt-1 text-[10px] text-dark-500">Aucune validation.</p>
                        ) : (
                          <ul className="mt-1 space-y-1 text-[10px] text-dark-300">
                            {row.validations.map((v) => (
                              <li key={`${v.step}-${v.validatedAt}`}>
                                {CLIENT_STEPS.find((s) => s.id === v.step)?.label ?? v.step} · {v.author} ·{' '}
                                {formatDateTime(v.validatedAt)}
                              </li>
                            ))}
                            {row.consent && (
                              <li className="text-dark-400">
                                Consentement : {formatConsentLine(row.consent)}
                                {row.consent.text ? ` — « ${row.consent.text.slice(0, 90)} »` : ''}
                              </li>
                            )}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FeedbackCenterModal;

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, ExternalLink, Link2, RefreshCw, X } from 'lucide-react';
import { useModalFocus } from '../utils/useModalFocus';
import { listSpaceProjects, loadDraft } from '../space/state/projectStore';
import { loadShare } from '../space/cloud/share';
import { buildClientShareUrl } from '../space/cloud/snapshot';
import { formatLastVisit, formatShareDuration, summarizeVisits } from '../space/shareStats';

interface ClientLinkRow {
  id: string;
  name: string;
  clientName: string;
  shareId: string;
  version: number;
  publishedAt: string;
  visits: number;
  lastAt: string | null;
  totalSec: number;
  avgSec: number;
  comments: number;
  batOk: boolean;
  url: string;
}

interface ClientLinksModalProps {
  open: boolean;
  onClose: () => void;
}

/** Tableau de bord des liens clients : visites, dernière ouverture, temps passé. */
export const ClientLinksModal: React.FC<ClientLinksModalProps> = ({ open, onClose }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, open, { onEscape: onClose });
  const [rows, setRows] = useState<ClientLinkRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const summaries = listSpaceProjects();
      const next: ClientLinkRow[] = [];
      for (const summary of summaries) {
        const draft = loadDraft(summary.id);
        const share = draft?.share;
        if (!share?.shareId) continue;
        try {
          const sh = await loadShare(share.shareId);
          if (!sh) continue;
          const stats = summarizeVisits(sh.visits);
          next.push({
            id: summary.id,
            name: draft?.name || summary.name || 'Espace',
            clientName: draft?.clientName || summary.clientName || '',
            shareId: sh.shareId,
            version: sh.version,
            publishedAt: sh.publishedAt,
            visits: stats.count,
            lastAt: stats.lastAt,
            totalSec: stats.totalSec,
            avgSec: stats.avgSec,
            comments: sh.comments.length,
            batOk: Boolean(sh.batApproval),
            url: buildClientShareUrl(window.location.origin, window.location.pathname, sh.shareId)
          });
        } catch {
          next.push({
            id: summary.id,
            name: draft?.name || summary.name || 'Espace',
            clientName: draft?.clientName || summary.clientName || '',
            shareId: share.shareId,
            version: share.version ?? 1,
            publishedAt: share.publishedAt ?? '',
            visits: 0,
            lastAt: null,
            totalSec: 0,
            avgSec: 0,
            comments: 0,
            batOk: false,
            url: buildClientShareUrl(window.location.origin, window.location.pathname, share.shareId)
          });
        }
      }
      next.sort((a, b) => (b.lastAt || b.publishedAt).localeCompare(a.lastAt || a.publishedAt));
      setRows(next);
    } catch {
      setError('Impossible de charger les liens pour le moment.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  if (!open) return null;

  return (
    <div
      className="mz-share-modal fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Liens clients"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-dark-700/70 bg-dark-900 p-5 text-dark-100 shadow-2xl shadow-black/60"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
              <Link2 className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
                Suivi des partages
              </p>
              <h2 className="text-base font-black tracking-tight text-dark-50">Liens clients</h2>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              aria-label="Actualiser les liens"
              title="Actualiser"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-dark-800 text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100 disabled:opacity-40"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-dark-800 text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {error && (
          <p role="status" className="mt-3 text-[11px] font-semibold text-red-300">
            {error}
          </p>
        )}

        {loading && rows.length === 0 ? (
          <p className="mt-6 text-center text-[11px] text-dark-400">Chargement des liens…</p>
        ) : rows.length === 0 ? (
          <p className="mt-6 rounded-xl border border-dark-800 bg-dark-950/50 px-3 py-4 text-center text-[11px] text-dark-400">
            Aucun lien client publié pour l’instant. Publiez un espace depuis l’éditeur (Partager)
            pour suivre ici les ouvertures et le temps passé.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {rows.map((row) => (
              <li
                key={row.id}
                className="rounded-2xl border border-dark-800 bg-dark-950/50 p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-dark-50">{row.name}</p>
                    <p className="text-[10px] text-dark-400">
                      {row.clientName ? `${row.clientName} · ` : ''}Version {row.version}
                      {row.batOk ? ' · BAT validé' : ''}
                    </p>
                  </div>
                  <a
                    href={row.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-dark-700/70 px-2 text-[10px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                  >
                    <ExternalLink className="h-3 w-3" /> Ouvrir
                  </a>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-lg border border-dark-800 bg-dark-950/70 px-2 py-1.5">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-dark-500">Visites</p>
                    <p className="flex items-center gap-1 text-[12px] font-bold text-gold-400">
                      <Eye className="h-3 w-3" /> {row.visits}
                    </p>
                  </div>
                  <div className="rounded-lg border border-dark-800 bg-dark-950/70 px-2 py-1.5">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-dark-500">Temps total</p>
                    <p className="text-[12px] font-bold text-dark-100">{formatShareDuration(row.totalSec)}</p>
                  </div>
                  <div className="rounded-lg border border-dark-800 bg-dark-950/70 px-2 py-1.5">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-dark-500">Temps moyen</p>
                    <p className="text-[12px] font-bold text-dark-100">{formatShareDuration(row.avgSec)}</p>
                  </div>
                  <div className="rounded-lg border border-dark-800 bg-dark-950/70 px-2 py-1.5">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-dark-500">Retours</p>
                    <p className="text-[12px] font-bold text-dark-100">{row.comments} comm.</p>
                  </div>
                </div>
                <p className="mt-2 text-[10px] text-dark-400">
                  Dernière ouverture : {formatLastVisit(row.lastAt)}
                </p>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-4 text-[10px] leading-relaxed text-dark-500">
          Les visites et le temps passé sont enregistrés dans le partage, sans cookie ni profilage :
          seul le nombre d’ouvertures et la durée approximative sont conservés.
        </p>
      </div>
    </div>
  );
};

export default ClientLinksModal;

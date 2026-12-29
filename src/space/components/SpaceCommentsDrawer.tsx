import React, { useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  MessageCircle,
  Send,
  X
} from 'lucide-react';
import { tr, Lang } from '../../i18n';
import { PanelRun, SpaceComment } from '../types';
import { findPanelLocation } from '../cloud/snapshot';
import { formatDateTime } from '../utils/format';

const WALL_LABEL: Record<string, string> = {
  n: 'Fond',
  s: 'Façade',
  w: 'Gauche',
  e: 'Droite',
  circle: 'Mur circulaire'
};

export function commentTargetLabel(commentsRuns: PanelRun[], comment: SpaceComment): string {
  if (comment.target.kind === 'general') return 'Général';
  const a = comment.target.anchor;
  const loc = findPanelLocation(commentsRuns, a.panelId);
  const index = loc?.index ?? a.panelIndex;
  const wall = WALL_LABEL[loc?.wall ?? a.wall] ?? a.wall;
  return `Panneau ${index} · ${wall}`;
}

interface SpaceCommentsDrawerProps {
  open: boolean;
  onClose: () => void;
  comments: SpaceComment[];
  runs: PanelRun[];
  canComment: boolean;
  picking?: boolean;
  busy?: boolean;
  defaultAuthor?: string;
  onStartPinned?: () => void;
  lang?: Lang;
  onAddGeneral?: (author: string, text: string) => Promise<void>;
}

export const SpaceCommentsDrawer: React.FC<SpaceCommentsDrawerProps> = ({
  open,
  onClose,
  comments,
  runs,
  canComment,
  picking = false,
  busy = false,
  defaultAuthor = '',
  onStartPinned,
  lang = 'fr',
  onAddGeneral
}) => {
  const [author, setAuthor] = useState(defaultAuthor);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSend = async () => {
    if (!canComment || !onAddGeneral) return;
    const cleanText = text.trim();
    if (!cleanText) {
      setError('Écrivez votre commentaire avant de l’envoyer.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      await onAddGeneral(author.trim() || 'Client', cleanText);
      setText('');
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Envoi impossible. Vérifiez votre connexion et réessayez.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <aside
      aria-label="Commentaires"
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-40 flex max-h-[82vh] flex-col overflow-hidden rounded-t-3xl border border-dark-700/70 bg-dark-900/97 shadow-2xl shadow-black/60 backdrop-blur-xl sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-[380px] sm:rounded-none sm:rounded-l-3xl sm:border-y-0 sm:border-r-0"
    >
      {/* Header */}
      <div className="flex flex-shrink-0 items-center justify-between gap-2 border-b border-dark-800/80 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
            <MessageCircle className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-black tracking-tight text-dark-50">{tr(lang, 'Commentaires')}</h2>
            <p className="text-[10px] text-dark-400">
              {comments.length} message{comments.length > 1 ? 's' : ''} · épingles numérotées
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer les commentaires"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-dark-800 text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Liste */}
      <div className="custom-scrollbar min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3.5">
        {comments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-dark-700/70 bg-dark-950/40 p-5 text-center">
            <MessageCircle className="mx-auto h-6 w-6 text-dark-500" />
            <p className="mt-2 text-[11px] font-semibold text-dark-200">
              {tr(lang, 'Aucun commentaire pour l’instant')}
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-dark-400">
              Touchez un panneau dans la vue 3D pour y accrocher une note, ou ajoutez un
              commentaire général ci-dessous.
            </p>
          </div>
        ) : (
          comments.map((comment, index) => {
            const resolved = !!comment.resolved;
            return (
              <div
                key={comment.id}
                className={`rounded-2xl border p-3 ${
                  resolved
                    ? 'border-dark-800 bg-dark-950/40 opacity-80'
                    : 'border-dark-800 bg-dark-950/60'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                      resolved
                        ? 'bg-dark-800 text-dark-300'
                        : 'bg-gold-400 text-dark-950'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1 text-[10px] font-semibold text-gold-400">
                        <MapPin className="h-3 w-3 flex-shrink-0" />
                        <span className="truncate">
                          {commentTargetLabel(runs, comment)}
                        </span>
                      </span>
                      {resolved && (
                        <span className="inline-flex flex-shrink-0 items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          {tr(lang, 'Résolu')}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-dark-100">
                      {comment.text}
                    </p>
                    {comment.capture && (
                      <img
                        src={comment.capture}
                        alt="Capture de la vue au moment du commentaire"
                        className="mt-2 h-24 w-auto max-w-full rounded-lg border border-dark-800 object-cover"
                        loading="lazy"
                      />
                    )}
                    <p className="mt-1.5 text-[10px] text-dark-400">
                      {comment.author || 'Client'} · {formatDateTime(comment.createdAt)}
                    </p>

                    {(comment.replies || []).length > 0 && (
                      <div className="mt-2.5 space-y-2 border-l-2 border-gold-400/25 pl-2.5">
                        {(comment.replies || []).map((reply) => (
                          <div key={reply.id}>
                            <p className="text-[10px] font-bold text-gold-400">
                              Studio
                              <span className="ml-1.5 font-normal text-dark-400">
                                {formatDateTime(reply.createdAt)}
                              </span>
                            </p>
                            <p className="mt-0.5 whitespace-pre-wrap text-[11px] leading-relaxed text-dark-200">
                              {reply.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pied : ajout de commentaire */}
      {canComment && (
        <div className="flex-shrink-0 space-y-2.5 border-t border-dark-800/80 bg-dark-900/95 px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          {onStartPinned && (
            <button
              type="button"
              onClick={onStartPinned}
              disabled={picking || busy}
              className={`flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-[11px] font-bold transition-colors ${
                picking
                  ? 'border-gold-400/60 bg-gold-400/15 text-gold-400'
                  : 'border-dark-700/70 bg-dark-950/50 text-dark-200 hover:border-gold-400/40 hover:text-gold-400'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              {picking ? tr(lang, 'Touchez un panneau dans la vue 3D…') : tr(lang, 'Épingler sur un panneau')}
            </button>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              value={author}
              maxLength={40}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder={tr(lang, 'Votre nom')}
              aria-label="Votre nom"
              className="w-[110px] flex-shrink-0 rounded-xl border border-dark-700/70 bg-dark-950/70 px-2.5 py-2 text-[11px] font-semibold text-dark-100 outline-none placeholder:font-normal placeholder:text-dark-500 focus:border-gold-400/60"
            />
            <input
              type="text"
              value={text}
              maxLength={500}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Commentaire général…"
              aria-label="Commentaire général"
              className="min-w-0 flex-1 rounded-xl border border-dark-700/70 bg-dark-950/70 px-2.5 py-2 text-[11px] text-dark-100 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={sending || busy || !text.trim()}
              aria-label="Envoyer le commentaire"
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-gold-400 text-dark-950 transition-colors hover:bg-gold-300 disabled:cursor-default disabled:opacity-40"
            >
              {sending ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-dark-950/30 border-t-dark-950" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-[10px] font-medium text-red-300">
              {error}
            </p>
          )}
        </div>
      )}
    </aside>
  );
};

export default SpaceCommentsDrawer;

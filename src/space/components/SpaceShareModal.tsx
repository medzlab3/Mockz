import { ShareVisit, formatLastVisit, formatShareDuration, summarizeVisits } from '../shareStats';
import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileCheck2,
  Link2,
  MessageCircle,
  RefreshCw,
  Send,
  Download,
  FileDown,
  Mail,
  Plus,
  QrCode,
  Share2,
  Trash2,
  UploadCloud,
  X
} from 'lucide-react';
import {
  ShareLinkOptions,
  SpaceBatApproval,
  SpaceComment,
  SpaceProject,
  SpaceShareRef,
  SpaceValidation,
  SpaceVariantSnapshot,
  SpaceVote
} from '../types';
import { publishSpace } from '../cloud/publish';
import { loadShare, updateShareComments } from '../cloud/share';
import {
  CLIENT_STEPS,
  SHARE_ROLES,
  hashSharePassword,
  sanitizeShareOptions,
  validationSummary
} from '../shareLink';
import {
  MAX_VARIANTS,
  addVariant,
  removeVariant,
  restoreVariant,
  tallyVotes,
  variantLetter
} from '../variants';
import { activityKindLabel, appendActivity, makeActivity, mergeActivity } from '../activity';
import { buildFeedbackReport, exportFeedbackReportPdf } from '../feedbackReport';
import { shareQrDataUrl, shareQrFilename } from '../shareQr';
import { mailtoHref, safeEmail } from '../notify';
import { recordMetric } from '../../utils/productMetrics';
import { buildClientShareUrl } from '../cloud/snapshot';
import { commentTargetLabel } from './SpaceCommentsDrawer';
import { formatDateTime, makeId } from '../utils/format';
import { PanelRun } from '../types';
import { useModalFocus } from '../../utils/useModalFocus';

interface SpaceShareModalProps {
  open: boolean;
  project: SpaceProject;
  assetData: Record<string, string>;
  onClose: () => void;
  onPublished: (ref: SpaceShareRef) => void;
  /** Remonte les commentaires chargés pour afficher leurs épingles dans la scène studio. */
  onFeedback: (comments: SpaceComment[]) => void;
  onPreview: () => void;
  /** Renomme le projet (titre affiché côté client et dans le BAT). */
  onRenameProject: (name: string) => void;
  /** Applique un patch au projet (options du lien, variantes, journal). */
  onPatchProject: (patch: Partial<SpaceProject>) => void;
}

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function readable(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return fallback;
  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return 'Connexion impossible. Vérifiez votre réseau puis réessayez.';
  }
  return raw;
}

export const SpaceShareModal: React.FC<SpaceShareModalProps> = ({
  open,
  project,
  assetData,
  onClose,
  onPublished,
  onFeedback,
  onPreview,
  onRenameProject,
  onPatchProject
}) => {
  const shareRef = project.share;
  const [nameDraft, setNameDraft] = useState(project.name || '');
  useEffect(() => {
    if (open) setNameDraft(project.name || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const [publishing, setPublishing] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, label: '' });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, open);

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [comments, setComments] = useState<SpaceComment[]>([]);
  const [bat, setBat] = useState<SpaceBatApproval | null>(null);
  const [feedbackRuns, setFeedbackRuns] = useState<PanelRun[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyBusy, setReplyBusy] = useState<string | null>(null);
  const [toggleBusy, setToggleBusy] = useState<string | null>(null);
  const [optionsDraft, setOptionsDraft] = useState<ShareLinkOptions>(() =>
    sanitizeShareOptions(project.shareOptions)
  );
  const [passwordDraft, setPasswordDraft] = useState('');
  const [votes, setVotes] = useState<SpaceVote[]>([]);
  const [validations, setValidations] = useState<SpaceValidation[]>([]);
  const [feedbackVisits, setFeedbackVisits] = useState<ShareVisit[]>([]);
  const [feedbackVariants, setFeedbackVariants] = useState<SpaceVariantSnapshot[]>([]);
  const [qrData, setQrData] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);

  const fetchFeedback = useCallback(
    async (shareId: string) => {
      setFeedbackLoading(true);
      setFeedbackError(null);
      try {
        const sh = await loadShare(shareId);
        if (!sh) {
          setFeedbackError('Publication introuvable. Publiez à nouveau pour générer un lien.');
          setComments([]);
          setBat(null);
          onFeedback([]);
          return;
        }
        setComments(sh.comments);
        setBat(sh.batApproval);
        setFeedbackRuns(sh.snapshot.runs);
        setVotes(sh.votes ?? []);
        setValidations(sh.validations ?? []);
        setFeedbackVisits(sh.visits ?? []);
        setFeedbackVariants(sh.variants ?? []);
        onFeedback(sh.comments);
      } catch (err) {
        setFeedbackError(readable(err, 'Impossible de charger les retours client.'));
      } finally {
        setFeedbackLoading(false);
      }
    },
    [onFeedback]
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotice(null);
    setCopied(false);
    setProgress({ percent: 0, label: '' });
    if (shareRef?.shareId) {
      fetchFeedback(shareRef.shareId);
    } else {
      setComments([]);
      setBat(null);
      setVotes([]);
      setValidations([]);
      setFeedbackVisits([]);
      setFeedbackVariants([]);
      setFeedbackError(null);
    }
    setOptionsDraft(sanitizeShareOptions(project.shareOptions));
    setPasswordDraft('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, shareRef?.shareId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !publishing) handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, publishing]);

  const clientUrl = shareRef
    ? buildClientShareUrl(window.location.origin, window.location.pathname, shareRef.shareId)
    : '';

  useEffect(() => {
    let cancelled = false;
    if (!clientUrl) {
      setQrData(null);
      return;
    }
    shareQrDataUrl(clientUrl, 220)
      .then((url) => {
        if (!cancelled) setQrData(url);
      })
      .catch(() => {
        if (!cancelled) setQrData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [clientUrl]);

  if (!open) return null;

  const handleClose = () => {
    if (publishing) return;
    onFeedback([]);
    onClose();
  };

  const handleCopy = async () => {
    if (!clientUrl) return;
    try {
      await navigator.clipboard.writeText(clientUrl);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = clientUrl;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        /* ignore */
      }
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handlePublish = async () => {
    if (publishing) return;
    setPublishing(true);
    setError(null);
    setNotice(null);
    setProgress({ percent: 8, label: 'Préparation des visuels…' });
    try {
      const opts = sanitizeShareOptions({
        ...optionsDraft,
        passwordHash: passwordDraft.trim()
          ? hashSharePassword(passwordDraft.trim())
          : optionsDraft.passwordHash ?? null
      });
      const projectForPublish: SpaceProject = { ...project, shareOptions: opts };
      const res = await publishSpace(projectForPublish, assetData, {
        existingShareId: shareRef?.shareId ?? null,
        onProgress: (p) => {
          let percent = 10;
          if (p.phase === 'assets') {
            percent = 12 + Math.round((p.current / Math.max(1, p.total)) * 62);
          } else if (p.phase === 'share') {
            percent = 80;
          } else {
            percent = 100;
          }
          setProgress({ percent, label: p.label });
        }
      });
      recordMetric('share_published');
      onPublished({
        shareId: res.shareId,
        publishedAt: res.publishedAt,
        version: res.version
      });
      if (res.failedAssets.length > 0) {
        setNotice(
          `${res.failedAssets.length} visuel${res.failedAssets.length > 1 ? 's' : ''} n’${
            res.failedAssets.length > 1 ? 'ont' : 'a'
          } pas pu être envoyé${res.failedAssets.length > 1 ? 's' : ''}. Ils apparaîtront sans visuel côté client.`
        );
      }
      await fetchFeedback(res.shareId);
      onPatchProject({
        shareOptions: opts,
        variants: project.variants ?? [],
        activity: appendActivity(
          project.activity,
          makeActivity('publish', `Version v${res.version} publiée`, undefined)
        )
      });
      setOptionsDraft(opts);
      setPasswordDraft('');
      setProgress({ percent: 100, label: 'Publication prête' });
    } catch (err) {
      setError(readable(err, 'Publication impossible. Vérifiez votre connexion puis réessayez.'));
    } finally {
      setPublishing(false);
    }
  };

  const persistComments = async (next: SpaceComment[]) => {
    if (!shareRef?.shareId) return;
    await updateShareComments(shareRef.shareId, next);
    setComments(next);
    onFeedback(next);
  };

  const toggleResolved = async (comment: SpaceComment) => {
    if (replyBusy || toggleBusy) return;
    setToggleBusy(comment.id);
    setFeedbackError(null);
    try {
      const next = comments.map((c) =>
        c.id === comment.id ? { ...c, resolved: !c.resolved } : c
      );
      await persistComments(next);
    } catch (err) {
      setFeedbackError(readable(err, 'Mise à jour impossible.'));
    } finally {
      setToggleBusy(null);
    }
  };

  const sendReply = async (comment: SpaceComment) => {
    const text = (replyDrafts[comment.id] || '').trim();
    if (!text || replyBusy) return;
    setReplyBusy(comment.id);
    setFeedbackError(null);
    try {
      const next = comments.map((c) =>
        c.id === comment.id
          ? {
              ...c,
              replies: [
                ...(c.replies || []),
                {
                  id: makeId('rep'),
                  author: 'Studio',
                  text,
                  createdAt: new Date().toISOString()
                }
              ]
            }
          : c
      );
      await persistComments(next);
      setReplyDrafts((prev) => ({ ...prev, [comment.id]: '' }));
    } catch (err) {
      setFeedbackError(readable(err, 'Réponse non enregistrée.'));
    } finally {
      setReplyBusy(null);
    }
  };

  const saveOptions = () => {
    const next = sanitizeShareOptions({
      ...optionsDraft,
      passwordHash: passwordDraft.trim()
        ? hashSharePassword(passwordDraft.trim())
        : optionsDraft.passwordHash ?? null
    });
    setOptionsDraft(next);
    setPasswordDraft('');
    onPatchProject({
      shareOptions: next,
      activity: appendActivity(
        project.activity,
        makeActivity('options', `Options du lien enregistrées (${SHARE_ROLES.find((r) => r.id === next.role)?.label ?? next.role})`)
      )
    });
    setNotice('Options du lien enregistrées. Publiez une mise à jour pour les appliquer au lien client.');
  };

  const handleAddVariant = () => {
    const { project: next, added } = addVariant(project);
    if (!added) {
      setNotice(`Trois variantes maximum (${MAX_VARIANTS}). Retirez-en une avant d’en créer une autre.`);
      return;
    }
    const created = next.variants?.[next.variants.length - 1];
    onPatchProject({
      variants: next.variants,
      activity: appendActivity(
        project.activity,
        makeActivity('variant', `Variante créée : ${created?.name ?? 'Variante'}`)
      )
    });
    setNotice('Variante enregistrée depuis le brouillon actuel. Publiez pour la proposer au vote.');
  };

  const handleRestoreVariant = (variantId: string) => {
    const variant = (project.variants ?? []).find((v) => v.id === variantId);
    if (!variant) return;
    const restored = restoreVariant(project, variantId);
    onPatchProject({
      venue: restored.venue,
      annexes: restored.annexes,
      runs: restored.runs,
      stands: restored.stands,
      tour: restored.tour,
      views: restored.views,
      ambience: restored.ambience,
      assets: restored.assets,
      furniture: restored.furniture,
      freePanels: restored.freePanels,
      droneSettings: restored.droneSettings,
      immersionSettings: restored.immersionSettings,
      updatedAt: restored.updatedAt,
      activity: appendActivity(
        project.activity,
        makeActivity('variant', `Variante appliquée au brouillon : ${variant.name}`)
      )
    });
    setNotice(`Variante « ${variant.name} » appliquée au brouillon. Republiez pour la publier.`);
  };

  const handleRemoveVariant = (variantId: string) => {
    const variant = (project.variants ?? []).find((v) => v.id === variantId);
    onPatchProject({
      variants: removeVariant(project, variantId).variants,
      activity: appendActivity(
        project.activity,
        makeActivity('variant', `Variante retirée${variant ? ` : ${variant.name}` : ''}`)
      )
    });
  };

  const handleDownloadQr = () => {
    if (!qrData) return;
    const a = document.createElement('a');
    a.href = qrData;
    a.download = shareQrFilename(nameDraft || project.name || 'espace');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onPatchProject({
      activity: appendActivity(project.activity, makeActivity('qr', 'QR code du lien téléchargé'))
    });
  };

  const handleReport = async () => {
    if (reportBusy) return;
    setReportBusy(true);
    setError(null);
    try {
      const variantList = feedbackVariants.length > 0 ? feedbackVariants : project.variants ?? [];
      const model = buildFeedbackReport({
        projectName: nameDraft || project.name,
        clientName: project.clientName,
        version: shareRef?.version ?? 1,
        publishedAt: shareRef?.publishedAt,
        bat,
        comments,
        validations,
        votes,
        variants: variantList.map((v) => ({ id: v.id, name: v.name })),
        runs: feedbackRuns.length > 0 ? feedbackRuns : project.runs
      });
      const res = await exportFeedbackReportPdf(model);
      onPatchProject({
        activity: appendActivity(
          project.activity,
          makeActivity('report', `Récapitulatif PDF exporté (${res.pages} page${res.pages > 1 ? 's' : ''})`)
        )
      });
      setNotice(`Récapitulatif téléchargé : ${res.filename}`);
    } catch {
      setError('Export du récapitulatif impossible pour le moment.');
    } finally {
      setReportBusy(false);
    }
  };

  const unresolvedCount = comments.filter((c) => !c.resolved).length;
  const batCurrent = !!bat && shareRef && bat.version === shareRef.version;
  const validationState = validationSummary(validations);
  const variantList = feedbackVariants.length > 0 ? feedbackVariants : project.variants ?? [];
  const voteTally = tallyVotes(votes, variantList);
  const timeline = mergeActivity(project.activity, {
    comments,
    validations,
    votes,
    bat,
    variants: variantList.map((v) => ({ id: v.id, name: v.name }))
  });
  const activeRole = SHARE_ROLES.find((r) => r.id === optionsDraft.role) ?? SHARE_ROLES[0];
  const notifyEmail = safeEmail(optionsDraft.notifyEmail);
  const notifyHref =
    notifyEmail && shareRef
      ? mailtoHref(
          notifyEmail,
          `Retours client · ${nameDraft || project.name}`,
          `Bonjour,\n\n${comments.length} commentaire${comments.length > 1 ? 's' : ''} sur « ${
            nameDraft || project.name
          } » (version ${shareRef.version}).\n${
            unresolvedCount > 0 ? `${unresolvedCount} à traiter.\n` : ''
          }Étapes validées : ${validationState.done}/${validationState.total}.\n${
            bat ? `BAT validé par ${bat.name} (v${bat.version}).` : 'BAT en attente.'
          }\n\nOuvrir l’espace : ${clientUrl}`
        )
      : null;

  return (
    <div
      className="mz-share-modal fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Partager l’espace"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="mz-share-card flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-dark-700/70 bg-dark-900 shadow-2xl shadow-black/60">
        {/* Header */}
        <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-dark-800/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
              <Share2 className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
                Présenter
              </p>
              <h2 className="text-base font-black tracking-tight text-dark-50">
                Partager l’espace
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={publishing}
            aria-label="Fermer"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-dark-800 text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {/* Nom de l'espace (titre côté client + BAT) */}
          <label className="block">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-dark-400">
              Nom de l’espace
            </span>
            <input
              type="text"
              value={nameDraft}
              maxLength={60}
              onChange={(e) => {
                setNameDraft(e.target.value);
                if (e.target.value.trim()) onRenameProject(e.target.value);
              }}
              placeholder="Ex. Stand Votre Marque · Salon 2027"
              className="mt-1.5 w-full rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2 text-xs font-semibold text-dark-50 outline-none transition-colors placeholder:font-normal placeholder:text-dark-500 focus:border-gold-400/60"
            />
          </label>

          {/* Options du lien client */}
          <div className="rounded-2xl border border-dark-800 bg-dark-950/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-dark-300">
                Accès, filigrane et notifications
              </span>
              <span className="text-[10px] text-dark-500">{activeRole.label}</span>
            </div>
            <div className="mt-2.5 flex gap-1 rounded-xl border border-dark-800 bg-dark-950/60 p-1">
              {SHARE_ROLES.map((role) => {
                const active = optionsDraft.role === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    aria-pressed={active}
                    title={role.hint}
                    onClick={() => setOptionsDraft((prev) => ({ ...prev, role: role.id }))}
                    className={`min-w-0 flex-1 rounded-lg px-1.5 py-1.5 text-[10px] font-bold transition-colors ${
                      active
                        ? 'bg-gold-400 text-dark-950'
                        : 'text-dark-300 hover:bg-dark-800/80 hover:text-dark-100'
                    }`}
                  >
                    {role.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">{activeRole.hint}</p>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10px] font-semibold text-dark-400">Mot de passe du lien</span>
                <div className="mt-1 flex gap-1.5">
                  <input
                    type="text"
                    value={passwordDraft}
                    onChange={(e) => setPasswordDraft(e.target.value)}
                    placeholder={optionsDraft.passwordHash ? 'Mot de passe actif' : 'Aucun'}
                    aria-label="Mot de passe du lien"
                    className="min-w-0 flex-1 rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-[11px] text-dark-50 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
                  />
                  {optionsDraft.passwordHash && (
                    <button
                      type="button"
                      onClick={() => setOptionsDraft((prev) => ({ ...prev, passwordHash: null }))}
                      title="Retirer le mot de passe"
                      aria-label="Retirer le mot de passe"
                      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-dark-700/70 text-dark-400 transition-colors hover:border-red-400/40 hover:text-red-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold text-dark-400">Expiration du lien</span>
                <div className="mt-1 flex gap-1.5">
                  <input
                    type="datetime-local"
                    value={toLocalInput(optionsDraft.expiresAt)}
                    aria-label="Expiration du lien"
                    onChange={(e) =>
                      setOptionsDraft((prev) => ({
                        ...prev,
                        expiresAt: e.target.value ? new Date(e.target.value).toISOString() : null
                      }))
                    }
                    className="min-w-0 flex-1 rounded-lg border border-dark-700/70 bg-dark-950/70 px-2 py-1.5 text-[11px] text-dark-50 outline-none focus:border-gold-400/60"
                  />
                  {optionsDraft.expiresAt && (
                    <button
                      type="button"
                      onClick={() => setOptionsDraft((prev) => ({ ...prev, expiresAt: null }))}
                      title="Sans expiration"
                      aria-label="Retirer l’expiration"
                      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-dark-700/70 text-dark-400 transition-colors hover:border-red-400/40 hover:text-red-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[10px] font-semibold text-dark-400">Filigrane sur la vue client</span>
                <input
                  type="text"
                  value={optionsDraft.watermark ?? ''}
                  maxLength={80}
                  onChange={(e) =>
                    setOptionsDraft((prev) => ({ ...prev, watermark: e.target.value || null }))
                  }
                  placeholder="Ex. CONFIDENTIEL · proposition commerciale"
                  aria-label="Filigrane"
                  className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-[11px] text-dark-50 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
                />
                <span className="mt-1 block text-[10px] text-dark-500">
                  Un rôle Lecteur sans filigrane affiche automatiquement le nom du projet.
                </span>
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold text-dark-400">Étape mise en avant</span>
                <select
                  aria-label="Étape mise en avant"
                  value={optionsDraft.step ?? ''}
                  onChange={(e) =>
                    setOptionsDraft((prev) => ({
                      ...prev,
                      step: (e.target.value || null) as ShareLinkOptions['step']
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-[11px] text-dark-50 outline-none focus:border-gold-400/60"
                >
                  <option value="">Tout le projet</option>
                  {CLIENT_STEPS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold text-dark-400">
                  Message d’accueil personnalisé (français)
                </span>
                <input
                  type="text"
                  maxLength={200}
                  value={optionsDraft.messages?.fr?.welcome ?? ''}
                  onChange={(e) => {
                    const w = e.target.value.slice(0, 200);
                    setOptionsDraft((prev) => ({
                      ...prev,
                      messages: {
                        fr: w ? { welcome: w } : undefined,
                        en: prev.messages?.en
                      }
                    }));
                  }}
                  placeholder="Ex. Merci de nous retourner vos remarques avant vendredi."
                  aria-label="Message d’accueil français"
                  className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-[11px] text-dark-50 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold text-dark-400">
                  Message d’accueil personnalisé (anglais)
                </span>
                <input
                  type="text"
                  maxLength={200}
                  value={optionsDraft.messages?.en?.welcome ?? ''}
                  onChange={(e) => {
                    const w = e.target.value.slice(0, 200);
                    setOptionsDraft((prev) => ({
                      ...prev,
                      messages: {
                        fr: prev.messages?.fr,
                        en: w ? { welcome: w } : undefined
                      }
                    }));
                  }}
                  placeholder="Ex. Please share your comments before Friday."
                  aria-label="Message d’accueil anglais"
                  className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-[11px] text-dark-50 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold text-dark-400">Webhook (POST JSON)</span>
                <input
                  type="url"
                  value={optionsDraft.webhookUrl ?? ''}
                  onChange={(e) =>
                    setOptionsDraft((prev) => ({ ...prev, webhookUrl: e.target.value || null }))
                  }
                  placeholder="https://…"
                  aria-label="Webhook de notification"
                  className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-[11px] text-dark-50 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold text-dark-400">E-mail de notification</span>
                <input
                  type="email"
                  value={optionsDraft.notifyEmail ?? ''}
                  onChange={(e) =>
                    setOptionsDraft((prev) => ({ ...prev, notifyEmail: e.target.value || null }))
                  }
                  placeholder="studio@exemple.com"
                  aria-label="E-mail de notification"
                  className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-[11px] text-dark-50 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
                />
              </label>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <p className="text-[10px] leading-relaxed text-dark-500">
                Le mot de passe et l’expiration sont vérifiés côté client (protection simple).
              </p>
              <button
                type="button"
                onClick={saveOptions}
                disabled={publishing}
                className="inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-gold-400/40 bg-gold-400/10 px-2.5 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-50"
              >
                Enregistrer les options
              </button>
            </div>
          </div>

          {/* État de publication */}
          {shareRef ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-dark-100">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Publié · version v{shareRef.version}
                </span>
                <span className="text-[10px] text-dark-400">
                  {formatDateTime(shareRef.publishedAt)}
                </span>
              </div>

              <div className="flex items-stretch gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-dark-700/70 bg-dark-950/70 px-3">
                  <Link2 className="h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
                  <input
                    type="text"
                    readOnly
                    value={clientUrl}
                    aria-label="Lien client"
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-w-0 flex-1 bg-transparent py-2.5 font-mono text-[10px] text-dark-200 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className={`inline-flex h-10 flex-shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold transition-colors ${
                    copied
                      ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-300'
                      : 'border-gold-400/40 bg-gold-400/10 text-gold-400 hover:bg-gold-400/20'
                  }`}
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copié' : 'Copier'}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={clientUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-dark-700/70 bg-dark-950/50 px-3 text-[11px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Ouvrir le lien
                </a>
                <button
                  type="button"
                  onClick={onPreview}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-dark-700/70 bg-dark-950/50 px-3 text-[11px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Aperçu local
                </button>
                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={publishing}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-dark-700/70 bg-dark-950/50 px-3 text-[11px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${publishing ? 'animate-spin' : ''}`} />
                  {publishing ? 'Publication…' : 'Mettre à jour'}
                </button>
              </div>
              {qrData && (
                <div className="flex items-center gap-3 rounded-xl border border-dark-800 bg-dark-950/50 p-2.5">
                  <img
                    src={qrData}
                    alt="QR code du lien client"
                    className="h-20 w-20 flex-shrink-0 rounded-lg bg-white p-1"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-dark-100">
                      <QrCode className="h-3.5 w-3.5 text-gold-400" />
                      QR code du lien
                    </p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-dark-400">
                      À imprimer sur un carton, un faire-part ou un écran d’accueil : le client
                      scanne et découvre l’espace en 3D.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    className="inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-dark-700/70 px-2.5 text-[10px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                  >
                    <Download className="h-3 w-3" />
                    PNG
                  </button>
                </div>
              )}

              <p className="text-[10px] leading-relaxed text-dark-400">
                Une mise à jour publie le brouillon actuel en version v{(shareRef.version ?? 0) + 1}
                {' '}sans effacer les commentaires ni le BAT du client.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-dark-800 bg-dark-950/50 p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-gold-400/25 bg-gold-400/10 text-gold-400">
                  <UploadCloud className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-dark-50">Publier une version figée</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-dark-400">
                    Le client recevra un lien privé pour explorer l’espace en 3D, suivre le
                    parcours POV, laisser des commentaires et valider son bon à tirer · sans
                    jamais voir votre brouillon en cours d’édition.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handlePublish}
                disabled={publishing}
                className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gold-400 px-4 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95 disabled:cursor-default disabled:opacity-60"
              >
                {publishing ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-dark-950/30 border-t-dark-950" />
                    Publication…
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    Publier et générer le lien
                  </>
                )}
              </button>
            </div>
          )}

          {/* Variantes A/B/C */}
          <div className="rounded-2xl border border-dark-800 bg-dark-950/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-dark-300">
                Variantes A/B/C
              </span>
              <button
                type="button"
                onClick={handleAddVariant}
                disabled={(project.variants ?? []).length >= MAX_VARIANTS || publishing}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-40"
              >
                <Plus className="h-3 w-3" />
                Créer une variante
              </button>
            </div>
            {(project.variants ?? []).length === 0 ? (
              <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
                Enregistrez jusqu’à trois versions du brouillon (A, B, C). Après publication, le
                client bascule entre elles dans sa vue 3D, vote pour celle qu’il préfère et
                commente chaque variante.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {(project.variants ?? []).map((v, index) => (
                  <li
                    key={v.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-dark-800 bg-dark-950/60 px-2.5 py-2"
                  >
                    <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-dark-100">
                      <span className="mr-1.5 rounded bg-gold-400/15 px-1.5 py-0.5 text-[10px] text-gold-400">
                        {variantLetter(index)}
                      </span>
                      {v.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRestoreVariant(v.id)}
                      className="h-7 flex-shrink-0 rounded-lg border border-dark-700/70 px-2 text-[10px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                    >
                      Appliquer
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveVariant(v.id)}
                      aria-label={`Retirer ${v.name}`}
                      className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg border border-dark-700/70 text-dark-400 transition-colors hover:border-red-400/40 hover:text-red-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[10px] leading-relaxed text-dark-500">
              Les variantes sont jointes à la publication ; le vote et les commentaires par
              variante remontent dans les retours ci-dessous.
            </p>
          </div>

          {/* Progression */}
          {publishing && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-dark-800 bg-dark-950/60 px-3.5 py-3"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-dark-200">
                <span>{progress.label || 'Publication…'}</span>
                <span className="font-mono text-dark-400">{progress.percent} %</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-dark-800">
                <div
                  className="h-full rounded-full bg-gold-400 transition-[width] duration-300"
                  style={{ width: `${Math.max(4, progress.percent)}%` }}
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
          {notice && (
            <div className="flex items-start gap-2 rounded-xl border border-gold-400/25 bg-gold-400/[0.07] px-3.5 py-2.5 text-[11px] leading-relaxed text-dark-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
              <span>{notice}</span>
            </div>
          )}

          {/* Retours client */}
          {shareRef && (
            <div className="border-t border-dark-800/80 pt-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-dark-200">
                    Retours du client
                  </span>
                  <p className="mt-0.5 text-[10px] text-dark-400">
                    {comments.length > 0
                      ? `${comments.length} commentaire${comments.length > 1 ? 's' : ''} · ${unresolvedCount} à traiter`
                      : 'Aucun commentaire pour le moment'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => shareRef.shareId && fetchFeedback(shareRef.shareId)}
                  disabled={feedbackLoading || publishing}
                  className="inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-dark-700/70 px-2.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${feedbackLoading ? 'animate-spin' : ''}`} />
                  {feedbackLoading ? 'Chargement…' : 'Actualiser'}
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleReport}
                  disabled={reportBusy || publishing}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dark-700/70 bg-dark-950/50 px-2.5 text-[10px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-50"
                >
                  <FileDown className="h-3 w-3" />
                  {reportBusy ? 'Préparation…' : 'Récapitulatif PDF'}
                </button>
                {notifyHref && (
                  <a
                    href={notifyHref}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dark-700/70 bg-dark-950/50 px-2.5 text-[10px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                  >
                    <Mail className="h-3 w-3" />
                    Prévenir par e-mail
                  </a>
                )}
                <span className="inline-flex h-8 items-center gap-1.5 rounded-lg px-1 text-[10px] text-dark-400">
                  Étapes {validationState.done}/{validationState.total}
                </span>
              </div>

              {/* BAT */}
              <div
                className={`mt-3 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 ${
                  bat
                    ? 'border-gold-400/25 bg-gold-400/[0.06]'
                    : 'border-dark-800 bg-dark-950/50'
                }`}
              >
                {bat ? (
                  <FileCheck2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-gold-400" />
                ) : (
                  <FileCheck2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-dark-400" />
                )}
                <div className="min-w-0 flex-1">
                  {bat ? (
                    <>
                      <p className="text-[11px] font-bold text-dark-50">
                        Bon à tirer validé{' '}
                        <span className={batCurrent ? 'text-gold-400' : 'text-dark-400'}>
                          · v{bat.version}
                        </span>
                        {!batCurrent && shareRef && bat.version < shareRef.version && (
                          <span className="ml-1.5 font-normal text-dark-400">
                            (version publiée actuelle : v{shareRef.version})
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-[10px] text-dark-400">
                        Par {bat.name} · {formatDateTime(bat.approvedAt)}
                      </p>
                      {bat.notes && (
                        <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-dark-950/60 px-2.5 py-2 text-[11px] leading-relaxed text-dark-200">
                          {bat.notes}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="text-[11px] font-bold text-dark-200">BAT en attente</p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-dark-400">
                        Le client n’a pas encore validé le bon à tirer. Vous le verrez ici dès
                        qu’il l’aura signé.
                      </p>
                    </>
                  )}
                </div>
              </div>

              {(() => {
                const visitSummary = summarizeVisits(feedbackVisits);
                if (visitSummary.count === 0) return null;
                return (
                  <div className="mt-2 rounded-xl border border-dark-800 bg-dark-950/40 px-3 py-2 text-[10px] leading-relaxed text-dark-400">
                    <span className="font-semibold text-dark-200">
                      Visites : {visitSummary.count}
                    </span>
                    {' · '}dernière ouverture {formatLastVisit(visitSummary.lastAt)}
                    {' · '}temps moyen {formatShareDuration(visitSummary.avgSec)}
                  </div>
                );
              })()}
              {(validations.length > 0 || voteTally.length > 0) && (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {validations.length > 0 && (
                    <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/[0.05] px-3 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-300">
                        Étapes validées
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {CLIENT_STEPS.map((step) => {
                          const done = validations.find((v) => v.step === step.id);
                          return (
                            <li key={step.id} className="flex items-center gap-1.5 text-[10px]">
                              <span
                                className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${
                                  done ? 'bg-emerald-400' : 'bg-dark-600'
                                }`}
                              />
                              <span className={done ? 'text-dark-100' : 'text-dark-500'}>
                                {step.label}
                              </span>
                              {done && (
                                <span className="truncate text-dark-400">· {done.author}</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                  {voteTally.length > 0 && (
                    <div className="rounded-xl border border-gold-400/25 bg-gold-400/[0.05] px-3 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-gold-400">
                        Votes des variantes
                      </p>
                      <ul className="mt-1.5 space-y-1">
                        {voteTally.map((v, index) => (
                          <li
                            key={v.variantId}
                            className="flex items-center justify-between gap-2 text-[10px]"
                          >
                            <span className="min-w-0 truncate text-dark-200">
                              {variantLetter(index)} · {v.name}
                            </span>
                            <span className="flex-shrink-0 font-bold text-gold-400">
                              {v.count} vote{v.count > 1 ? 's' : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {feedbackError && (
                <p role="alert" className="mt-2 text-[10px] font-medium text-red-300">
                  {feedbackError}
                </p>
              )}

              {/* Liste des commentaires */}
              <div className="mt-3 space-y-2.5">
                {!feedbackLoading && comments.length === 0 && !feedbackError && (
                  <div className="rounded-xl border border-dashed border-dark-700/60 px-3.5 py-4 text-center text-[10px] leading-relaxed text-dark-400">
                    Aucun retour pour l’instant. Le client peut épingler ses remarques sur les
                    panneaux depuis son lien.
                  </div>
                )}
                {comments.map((comment, index) => {
                  const busy = replyBusy === comment.id || toggleBusy === comment.id;
                  return (
                    <div
                      key={comment.id}
                      className={`rounded-xl border p-3 ${
                        comment.resolved
                          ? 'border-dark-800 bg-dark-950/40 opacity-80'
                          : 'border-dark-800 bg-dark-950/60'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                            comment.resolved
                              ? 'bg-dark-800 text-dark-300'
                              : 'bg-gold-400 text-dark-950'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="inline-flex min-w-0 items-center gap-1 text-[10px] font-semibold text-gold-400">
                              <MessageCircle className="h-3 w-3 flex-shrink-0" />
                              <span className="truncate">
                                {commentTargetLabel(
                                  feedbackRuns.length > 0 ? feedbackRuns : project.runs,
                                  comment
                                )}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleResolved(comment)}
                              disabled={busy}
                              className={`inline-flex h-6 flex-shrink-0 items-center gap-1 rounded-full border px-2 text-[10px] font-bold transition-colors disabled:opacity-50 ${
                                comment.resolved
                                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300 hover:border-emerald-400/50'
                                  : 'border-dark-700 text-dark-300 hover:border-gold-400/50 hover:text-gold-400'
                              }`}
                            >
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              {comment.resolved ? 'Résolu' : 'À traiter'}
                            </button>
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
                          <p className="mt-1 text-[10px] text-dark-400">
                            {comment.author || 'Client'} · {formatDateTime(comment.createdAt)}
                            {comment.variantId && (
                              <span className="ml-1.5 rounded bg-gold-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-gold-400">
                                {variantList.find((v) => v.id === comment.variantId)?.name ??
                                  'Variante'}
                              </span>
                            )}
                          </p>

                          {(comment.replies || []).length > 0 && (
                            <div className="mt-2 space-y-1.5 border-l-2 border-gold-400/25 pl-2.5">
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

                          <div className="mt-2 flex items-center gap-1.5">
                            <input
                              type="text"
                              value={replyDrafts[comment.id] || ''}
                              maxLength={400}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [comment.id]: e.target.value
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  sendReply(comment);
                                }
                              }}
                              placeholder="Répondre au client…"
                              aria-label="Répondre au commentaire"
                              className="min-w-0 flex-1 rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-[11px] text-dark-100 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
                            />
                            <button
                              type="button"
                              onClick={() => sendReply(comment)}
                              disabled={busy || !(replyDrafts[comment.id] || '').trim()}
                              aria-label="Envoyer la réponse"
                              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-gold-400/90 text-dark-950 transition-colors hover:bg-gold-300 disabled:opacity-30"
                            >
                              {replyBusy === comment.id ? (
                                <span className="h-3 w-3 animate-spin rounded-full border-2 border-dark-950/30 border-t-dark-950" />
                              ) : (
                                <Send className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Journal d'activité */}
          <div className="border-t border-dark-800/80 pt-4">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-dark-200">
              Journal d’activité
            </span>
            <p className="mt-0.5 text-[10px] text-dark-400">
              Publications, options du lien, variantes, retours du client et exports.
            </p>
            {timeline.length === 0 ? (
              <p className="mt-2 rounded-xl border border-dashed border-dark-700/60 px-3 py-3 text-center text-[10px] text-dark-400">
                Aucune activité pour le moment.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {timeline.slice(0, 14).map((event) => (
                  <li
                    key={event.id}
                    className="flex items-start gap-2 rounded-lg border border-dark-800/70 bg-dark-950/40 px-2.5 py-2 text-[10px]"
                  >
                    <span className="mt-0.5 flex-shrink-0 rounded bg-dark-800 px-1.5 py-0.5 font-bold uppercase tracking-[0.08em] text-dark-300">
                      {activityKindLabel(event.kind)}
                    </span>
                    <span className="min-w-0 flex-1 leading-relaxed text-dark-200">
                      {event.label}
                      {event.actor && (
                        <span className="ml-1 text-dark-500">· {event.actor}</span>
                      )}
                    </span>
                    <span className="flex-shrink-0 whitespace-nowrap text-dark-500">
                      {formatDateTime(event.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SpaceShareModal;

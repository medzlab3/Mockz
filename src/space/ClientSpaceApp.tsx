import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  Lock,
  MapPin,
  Maximize2,
  MessageCircle,
  Minimize2,
  Play,
  RefreshCw,
  Send,
  ShieldAlert
} from 'lucide-react';
import {
  ClientStep,
  CommentAnchor,
  ShareLinkOptions,
  SpaceBatApproval,
  SpaceComment,
  SpaceCommentPin,
  SpaceShare,
  SpaceSnapshot,
  SpaceValidation,
  SpaceVariantSnapshot,
  SpaceVote
} from './types';
import type { ShareConsent, SpaceVoteLogEntry } from './types';
import { StudioView, ViewKind } from './geometry/views';
import {
  loadShare,
  loadClientAssets,
  shareAssetIds,
  updateShareBAT,
  updateShareComments,
  updateShareValidations,
  updateShareVotes,
  updateShareVisits,
  updateShareVoteLog,
  updateShareConsent} from './cloud/share';
import {
  CLIENT_STEPS,
  DEFAULT_SHARE_OPTIONS,
  roleCan,
  sanitizeShareOptions,
  shareGate,
  upsertValidation,
  validationSummary,
  verifySharePassword
} from './shareLink';
import { projectFromSnapshot, voteFor, variantLetter, tallyVotes } from './variants';
import { buildWebhookPayload, dispatchWebhook } from './notify';
import { buildProjectBundle, downloadProjectBundle } from './state/projectFiles';
import { detectLang, getLang, setLang, tr, Lang } from '../i18n';
import { appendVisit, closeVisit, createVisit } from './shareStats';
import { readShareCache, saveShareCache } from './shareCache';
import { buildConsent, DEFAULT_CONSENT_TEXT } from './consent';
import { portalMessages } from './clientMessages';
import { appendVoteLog, voteLogFromVotes } from './voteHistory';
import { watermarkTextForRole } from '../utils/watermark';
import { SignaturePad } from '../components/SignaturePad';
import { referencedAssetIds } from './cloud/snapshot';
import { buildSnapshot } from './cloud/snapshot';
import { loadDraft } from './state/projectStore';
import { getStoredAsset } from './state/assetsStore';
import { findPanelLocation } from './cloud/snapshot';
import { SpaceCanvas, SpaceCanvasHandle, PanelAnchorHit } from './components/SpaceCanvas';
import { ViewsBar } from './components/ViewsBar';
import { TourHud } from './components/TourHud';
import { TourLiveState } from './scene/TourController';
import { SpaceCommentsDrawer } from './components/SpaceCommentsDrawer';
import { SpaceBatModal } from './components/SpaceBatModal';
import { formatDateTime, makeId } from './utils/format';
import '../styles/space-shell.css';

const WALL_LABEL: Record<string, string> = {
  n: 'Fond',
  s: 'Façade',
  w: 'Gauche',
  e: 'Droite',
  circle: 'Mur circulaire'
};

const CLIENT_NAME_KEY = 'mockz_space_client_name';

function readableError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return fallback;
  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return 'Connexion impossible. Vérifiez votre réseau puis réessayez.';
  }
  return raw;
}

export function ClientSpaceApp() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const shareId = params.get('s') || '';
  const previewId = params.get('preview') || '';
  const isPreview = !shareId && !!previewId;
  const [lang, setLangState] = useState<Lang>(() => {
    const q = params.get('lang');
    return q ? detectLang({ search: q }) : getLang();
  });
  const changeLang = () => {
    const next: Lang = lang === 'fr' ? 'en' : 'fr';
    setLangState(next);
    setLang(next);
  };
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Suivi du temps passé sur un lien publié (tableau de bord des liens clients).
  useEffect(() => {
    if (isPreview || !shareId) return;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      if (document.visibilityState === 'visible') activeSecRef.current += Math.max(0, (now - last) / 1000);
      last = now;
    };
    const flush = () => {
      const id = visitIdRef.current;
      if (!id) return;
      const next = closeVisit(visitsRef.current, id, activeSecRef.current);
      visitsRef.current = next;
      void updateShareVisits(shareId, next).catch(() => {});
    };
    const iv = window.setInterval(() => {
      tick();
      flush();
    }, 15000);
    const onVis = () => {
      tick();
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      tick();
      flush();
      window.clearInterval(iv);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isPreview, shareId]);

  const canvasRef = useRef<SpaceCanvasHandle>(null);
  const loadTokenRef = useRef(0);
  const assetDataRef = useRef<Record<string, string>>({});
  const readyRef = useRef(false);
  const visitsRef = useRef<ReturnType<typeof appendVisit>>([]);
  const visitIdRef = useRef<string | null>(null);
  const activeSecRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [progress, setProgress] = useState({ percent: 4, label: 'Préparation de votre espace…' });

  const [snapshot, setSnapshot] = useState<SpaceSnapshot | null>(null);
  const [, setShare] = useState<SpaceShare | null>(null);
  const [options, setOptions] = useState<ShareLinkOptions>(DEFAULT_SHARE_OPTIONS);
  const [variants, setVariants] = useState<SpaceVariantSnapshot[]>([]);
  const [votes, setVotes] = useState<SpaceVote[]>([]);
  const [validations, setValidations] = useState<SpaceValidation[]>([]);
  const [voteLog, setVoteLog] = useState<SpaceVoteLogEntry[]>([]);
  const [consent, setConsent] = useState<ShareConsent | null>(null);
  const [signatureDraft, setSignatureDraft] = useState<string | null>(null);
  const [consentTextDraft, setConsentTextDraft] = useState(DEFAULT_CONSENT_TEXT);
  const [offlineCache, setOfflineCache] = useState(false);
  const [activeVariantId, setActiveVariantId] = useState<string | null>(null);
  const [validationsOpen, setValidationsOpen] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [version, setVersion] = useState(1);
  useEffect(() => {
    try {
      if (shareId && sessionStorage.getItem(`mockz_share_unlocked_${shareId}`) === '1') {
        setUnlocked(true);
      }
    } catch {
      /* ignore */
    }
  }, [shareId]);
  const [publishedAt, setPublishedAt] = useState('');
  const [comments, setComments] = useState<SpaceComment[]>([]);
  const [bat, setBat] = useState<SpaceBatApproval | null>(null);
  const [assetData, setAssetData] = useState<Record<string, string>>({});
  assetDataRef.current = assetData;

  const [viewKind, setViewKind] = useState<StudioView>('perspective');
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [tourState, setTourState] = useState<TourLiveState | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [refreshBusy, setRefreshBusy] = useState(false);
  const [hintVisible, setHintVisible] = useState(true);
  const isTouch = useMemo(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches,
    []
  );
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const welcomeKey = `mockz_client_welcome_${shareId || previewId || 'espace'}`;
  useEffect(() => {
    if (!snapshot) return;
    try {
      if (!localStorage.getItem(welcomeKey)) setWelcomeOpen(true);
    } catch {
      /* ignore */
    }
  }, [snapshot, welcomeKey]);
  const dismissWelcome = useCallback(() => {
    setWelcomeOpen(false);
    try {
      localStorage.setItem(welcomeKey, '1');
    } catch {
      /* ignore */
    }
  }, [welcomeKey]);
  const [toast, setToast] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commentMode, setCommentMode] = useState(false);
  const [pickMiss, setPickMiss] = useState(false);
  const [draftComment, setDraftComment] = useState<{
    anchor: CommentAnchor;
    label: string;
  } | null>(null);
  const [commentAuthor, setCommentAuthor] = useState<string>(() => {
    try {
      return localStorage.getItem(CLIENT_NAME_KEY) || '';
    } catch {
      return '';
    }
  });
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [batOpen, setBatOpen] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const activeVariant = variants.find((v) => v.id === activeVariantId) ?? null;
  const view = snapshot ? (activeVariant?.snapshot ?? snapshot) : null;

  /** Capture automatique de la vue 3D au moment du commentaire (JPEG 480 px). */
  const captureView = useCallback((): string | undefined => {
    try {
      const fromCanvas = canvasRef.current?.exportImage('jpeg', { width: 480 });
      if (fromCanvas) return fromCanvas;
    } catch {
      /* ignore */
    }
    try {
      const canvas = document.querySelector('.client-space canvas') as HTMLCanvasElement | null;
      if (!canvas) return undefined;
      const cw = 480;
      const ch = Math.max(1, Math.round((cw * canvas.height) / Math.max(1, canvas.width)));
      const off = document.createElement('canvas');
      off.width = cw;
      off.height = ch;
      const c = off.getContext('2d');
      if (!c) return undefined;
      c.drawImage(canvas, 0, 0, cw, ch);
      return off.toDataURL('image/jpeg', 0.68);
    } catch {
      return undefined;
    }
  }, []);

  const notifyStudio = useCallback(
    (event: 'comment' | 'vote' | 'validation' | 'bat', text: string, extra: Record<string, unknown> = {}) => {
      if (isPreview || !shareId) return;
      const url = options.webhookUrl;
      if (!url) return;
      const projectName = (activeVariant?.snapshot ?? snapshot)?.name || 'Espace';
      void dispatchWebhook(url, buildWebhookPayload(event, projectName, text, extra));
    },
    [isPreview, shareId, options.webhookUrl, snapshot, activeVariant]
  );

  // ── Chargement initial / actualisation ─────────────────────
  const load = useCallback(
    async (force = false) => {
      const token = (loadTokenRef.current += 1);
      if (!force) {
        setLoadState('loading');
        setLoadError('');
        setProgress({ percent: 6, label: 'Connexion au partage…' });
      }
      try {
        if (isPreview) {
          const draft = loadDraft(previewId);
          if (!draft) throw new Error('Aucun brouillon local pour cet aperçu.');
          const snap = buildSnapshot(draft);
          // Le brouillon complet porte aussi les panneaux libres et le mobilier
          // (visuels de kakémonos, logos suspendus, marquages de cubes/piliers…).
          const ids = referencedAssetIds(draft);
          setProgress({ percent: 35, label: 'Chargement des visuels…' });
          const loaded: Record<string, string> = {};
          let done = 0;
          for (const id of ids) {
            const stored = await getStoredAsset(id).catch(() => null);
            if (stored?.dataUrl) loaded[id] = stored.dataUrl;
            done += 1;
            if (token === loadTokenRef.current) {
              setProgress({
                percent: 35 + Math.round((done / Math.max(1, ids.length)) * 60),
                label: `Chargement des visuels ${done}/${ids.length}`
              });
            }
          }
          if (token !== loadTokenRef.current) return;
          setAssetData((prev) => ({ ...prev, ...loaded }));
          setSnapshot(snap);
          setShare(null);
          setOptions(sanitizeShareOptions(draft.shareOptions));
          setVariants(draft.variants ?? []);
          setVotes([]);
          setValidations([]);
          setActiveVariantId(null);
          setVersion(1);
          setPublishedAt('');
          setComments([]);
          setBat(null);
          setLoadState('ready');
          readyRef.current = true;
          setProgress({ percent: 100, label: 'Prêt' });
          return;
        }

        if (!shareId) throw new Error('Lien incomplet : identifiant de partage manquant.');
        setProgress({ percent: 10, label: 'Ouverture du lien…' });
        let sh = await loadShare(shareId).catch(() => null);
        let cached = false;
        if (!sh) {
          sh = readShareCache(shareId);
          cached = Boolean(sh);
        }
        if (!sh) {
          throw new Error('Ce lien n’existe pas ou la publication n’est plus disponible.');
        }
        saveShareCache(sh);
        setOfflineCache(cached);
        if (token !== loadTokenRef.current) return;
        setShare(sh);
        setSnapshot(sh.snapshot);
        setOptions(sh.options ?? DEFAULT_SHARE_OPTIONS);
        setVariants(sh.variants ?? []);
        setVotes(sh.votes ?? []);
        setVoteLog(
          sh.voteLog && sh.voteLog.length > 0 ? sh.voteLog : voteLogFromVotes(sh.votes)
        );
        setConsent(sh.consent ?? null);
        setValidations(sh.validations ?? []);
        if (!isPreview) {
          const visit = createVisit(
            new Date(),
            typeof window !== 'undefined' && 'ontouchstart' in window
          );
          const nextVisits = appendVisit(sh.visits ?? [], visit);
          visitsRef.current = nextVisits;
          visitIdRef.current = visit.id;
          void updateShareVisits(sh.shareId, nextVisits).catch(() => {});
        }
        setActiveVariantId(null);
        setVersion(sh.version);
        setPublishedAt(sh.publishedAt);
        setComments(sh.comments);
        setBat(sh.batApproval);
        setProgress({ percent: 32, label: 'Préparation de votre espace…' });

        const ids = shareAssetIds(sh.snapshot);
        const { assetData: loaded } = await loadClientAssets(
          ids,
          assetDataRef.current,
          (done, total) => {
            if (token !== loadTokenRef.current) return;
            setProgress({
              percent: 32 + Math.round((done / Math.max(1, total)) * 63),
              label:
                total > 0
                  ? `Chargement des visuels ${done}/${total}`
                  : 'Préparation de votre espace…'
            });
          }
        );
        if (token !== loadTokenRef.current) return;
        setAssetData((prev) => ({ ...prev, ...loaded }));
        setLoadState('ready');
        readyRef.current = true;
        setProgress({ percent: 100, label: 'Prêt' });
      } catch (err) {
        if (token !== loadTokenRef.current) return;
        const message = readableError(err, 'Impossible de charger l’espace pour le moment.');
        if (force && readyRef.current) {
          showToast(message);
        } else {
          setLoadError(message);
          setLoadState('error');
        }
      }
    },
    [isPreview, previewId, shareId, showToast]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  // Astuce première visite (disparaît après 6 s)
  useEffect(() => {
    if (loadState !== 'ready') return;
    setHintVisible(true);
    const timer = window.setTimeout(() => setHintVisible(false), 6500);
    return () => window.clearTimeout(timer);
  }, [loadState]);

  // Plein écran
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      } else {
        document.documentElement.requestFullscreen?.().catch(() => {});
      }
    } catch {
      /* non supporté */
    }
  }, []);

  // ── Vues ───────────────────────────────────────────────────
  const handleSetView = useCallback((kind: ViewKind) => {
    setActiveSavedId(null);
    setViewKind(kind);
    canvasRef.current?.setView(kind, true);
  }, []);

  const handleApplySaved = useCallback((view: { id: string; position: [number, number, number]; target: [number, number, number] }) => {
    canvasRef.current?.applyCameraPose(view.position, view.target, true);
    setViewKind('free');
    setActiveSavedId(view.id);
  }, []);

  const handleUserOrbit = useCallback(() => {
    setViewKind('free');
    setActiveSavedId(null);
    setHintVisible(false);
  }, []);

  // ── Parcours POV ───────────────────────────────────────────
  const hasTour = (snapshot?.tour.waypoints.length ?? 0) > 0;

  const startTour = useCallback(() => {
    if (!hasTour) return;
    setDrawerOpen(false);
    setCommentMode(false);
    setBatOpen(false);
    setHintVisible(false);
    const ok = canvasRef.current?.startTour();
    if (ok) setActiveSavedId(null);
  }, [hasTour]);

  const stopTour = useCallback(() => {
    canvasRef.current?.stopTour();
    setTourState(null);
  }, []);

  useEffect(() => {
    if (!tourState) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        canvasRef.current?.tourControl('toggle');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        canvasRef.current?.tourControl('next');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        canvasRef.current?.tourControl('prev');
      } else if (e.key === 'Escape') {
        stopTour();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tourState, stopTour]);

  // ── Actualiser ─────────────────────────────────────────────
  const handleRefresh = useCallback(async () => {
    if (refreshBusy) return;
    setRefreshBusy(true);
    await load(true);
    setRefreshBusy(false);
    if (readyRef.current) showToast(tr(lang, 'Espace actualisé'));
  }, [refreshBusy, load, showToast]);

  // ── Commentaires ───────────────────────────────────────────
  const pins: SpaceCommentPin[] = useMemo(() => {
    const list: SpaceCommentPin[] = [];
    comments.forEach((c, index) => {
      if (c.target.kind === 'panel') {
        list.push({
          id: c.id,
          number: index + 1,
          anchor: c.target.anchor,
          resolved: c.resolved
        });
      }
    });
    return list;
  }, [comments]);

  const startPinnedComment = useCallback(() => {
    if (isPreview) return;
    setDrawerOpen(false);
    setDraftComment(null);
    setPickMiss(false);
    setCommentMode(true);
    setHintVisible(false);
  }, [isPreview]);

  const handlePickAnchor = useCallback(
    (hit: PanelAnchorHit | null) => {
      if (!snapshot || !hit) {
        setPickMiss(true);
        window.setTimeout(() => setPickMiss(false), 1800);
        return;
      }
      const loc = findPanelLocation((activeVariant?.snapshot ?? snapshot).runs, hit.panelId);
      const index = loc?.index ?? 1;
      const wall = loc?.wall ?? 's';
      const anchor: CommentAnchor = {
        panelId: hit.panelId,
        panelIndex: index,
        wall,
        face: hit.face,
        u: hit.u,
        v: hit.v,
        fallback: hit.world
      };
      setCommentMode(false);
      setPickMiss(false);
      setCommentError(null);
      setCommentText('');
      setDraftComment({
        anchor,
        label: `Panneau ${index} · ${WALL_LABEL[wall] ?? wall} · ${
          hit.face === 'inner' ? 'intérieur' : 'extérieur'
        }`
      });
    },
    [snapshot, activeVariant]
  );

  const persistComment = useCallback(
    async (newComment: SpaceComment) => {
      if (!shareId || isPreview) throw new Error('Les commentaires nécessitent un espace publié.');
      const next = [...comments, newComment];
      await updateShareComments(shareId, next);
      setComments(next);
    },
    [comments, isPreview, shareId]
  );

  const submitPinnedComment = async () => {
    if (!draftComment) return;
    const text = commentText.trim();
    if (!text) {
      setCommentError('Écrivez votre commentaire avant de l’envoyer.');
      return;
    }
    const author = commentAuthor.trim() || 'Client';
    setCommentBusy(true);
    setCommentError(null);
    try {
      const capture = captureView();
      const created: SpaceComment = {
        id: makeId('cmt'),
        author,
        text,
        createdAt: new Date().toISOString(),
        target: { kind: 'panel', anchor: draftComment.anchor },
        resolved: false,
        replies: [],
        ...(capture ? { capture } : {}),
        ...(activeVariantId ? { variantId: activeVariantId } : {})
      };
      await persistComment(created);
      try {
        localStorage.setItem(CLIENT_NAME_KEY, author);
      } catch {
        /* ignore */
      }
      notifyStudio('comment', `${author} : ${text.slice(0, 140)}`, {
        variant: activeVariant?.name ?? null
      });
      setDraftComment(null);
      setCommentText('');
      showToast(tr(lang, 'Commentaire ajouté'));
    } catch (err) {
      setCommentError(readableError(err, 'Envoi impossible. Réessayez.'));
    } finally {
      setCommentBusy(false);
    }
  };

  const addGeneralComment = useCallback(
    async (author: string, text: string) => {
      const cleanAuthor = author.trim() || 'Client';
      const created: SpaceComment = {
        id: makeId('cmt'),
        author: cleanAuthor,
        text,
        createdAt: new Date().toISOString(),
        target: { kind: 'general' },
        resolved: false,
        replies: [],
        ...(activeVariantId ? { variantId: activeVariantId } : {})
      };
      await persistComment(created);
      try {
        localStorage.setItem(CLIENT_NAME_KEY, cleanAuthor);
      } catch {
        /* ignore */
      }
      notifyStudio('comment', `${cleanAuthor} : ${text.slice(0, 140)}`, {
        variant: activeVariant?.name ?? null
      });
      showToast(tr(lang, 'Commentaire ajouté'));
    },
    [persistComment, showToast, activeVariantId, activeVariant, notifyStudio]
  );

  // ── BAT ────────────────────────────────────────────────────
  const submitBat = useCallback(
    async (name: string, notes: string) => {
      if (!shareId || isPreview) throw new Error('Validation indisponible en aperçu.');
      const approval: SpaceBatApproval = {
        approved: true,
        name,
        ...(notes ? { notes } : {}),
        approvedAt: new Date().toISOString(),
        version
      };
      await updateShareBAT(shareId, approval);
      setBat(approval);
      try {
        localStorage.setItem(CLIENT_NAME_KEY, name);
      } catch {
        /* ignore */
      }
      notifyStudio('bat', `${name} a validé le bon à tirer (version ${version}).`, {
        notes: notes || null
      });
    },
    [shareId, isPreview, version, notifyStudio]
  );

  const hasCurrentBat = !!bat && bat.version === version;

  // ── Variantes, votes et validations d'étapes ───────────────
  const submitVote = async (variantId: string) => {
    if (!shareId || isPreview) return;
    const author = commentAuthor.trim() || 'Client';
    try {
      const next = voteFor(votes, variantId, author);
      const nextLog = appendVoteLog(voteLog, {
        variantId,
        author,
        at: new Date()
      });
      await updateShareVotes(shareId, next);
      void updateShareVoteLog(shareId, nextLog).catch(() => {});
      setVotes(next);
      setVoteLog(nextLog);
      try {
        localStorage.setItem(CLIENT_NAME_KEY, author);
      } catch {
        /* ignore */
      }
      const name = variants.find((v) => v.id === variantId)?.name ?? 'Variante';
      showToast(tr(lang, 'Vote enregistré pour {name}', { name }));
      notifyStudio('vote', `${author} a voté pour ${name}`, { variant: name });
    } catch (err) {
      showToast(readableError(err, tr(lang, 'Vote non enregistré. Réessayez.')));
    }
  };

  const validateStep = async (step: ClientStep) => {
    if (!shareId || isPreview) return;
    const author = commentAuthor.trim() || 'Client';
    try {
      const now = new Date();
      const next = upsertValidation(validations, {
        step,
        author,
        validatedAt: now.toISOString(),
        ...(consent
          ? {
              consentText: consent.text,
              consentAt: consent.at,
              signatureDataUrl: consent.signatureDataUrl ?? null
            }
          : {})
      });
      await updateShareValidations(shareId, next);
      setValidations(next);
      try {
        localStorage.setItem(CLIENT_NAME_KEY, author);
      } catch {
        /* ignore */
      }
      const label = CLIENT_STEPS.find((s) => s.id === step)?.label ?? step;
      showToast(tr(lang, 'Étape validée : {label}', { label }));
      notifyStudio('validation', `${author} a validé l’étape « ${label} ».`, { step });
    } catch (err) {
      showToast(readableError(err, tr(lang, 'Validation non enregistrée. Réessayez.')));
    }
  };

  const saveConsent = async () => {
    if (!shareId || isPreview) return;
    const author = commentAuthor.trim() || 'Client';
    const next = buildConsent(consentTextDraft, author, new Date(), signatureDraft);
    try {
      await updateShareConsent(shareId, next);
      setConsent(next);
      showToast(tr(lang, 'Consentement enregistré'));
      notifyStudio('validation', `${next.author} a signé le consentement.`, { consent: true });
    } catch (err) {
      showToast(readableError(err, tr(lang, 'Consentement non enregistré. Réessayez.')));
    }
  };

  const copyEditableProject = async () => {
    if (!view) return;
    try {
      const copy = projectFromSnapshot(
        view,
        makeId('spc'),
        `${view.name || 'Espace'} · copie`
      );
      const bundle = await buildProjectBundle(copy);
      downloadProjectBundle(bundle);
      showToast(tr(lang, 'Copie éditable téléchargée'));
    } catch {
      showToast(tr(lang, 'Copie impossible pour le moment.'));
    }
  };

  // ── Rendu ──────────────────────────────────────────────────
  if (loadState === 'loading') {
    return (
      <div className="relative flex h-full min-h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-dark-950 px-6 text-dark-50">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(60% 50% at 50% 42%, rgba(255,195,0,0.09), transparent 70%)'
          }}
        />
        <div className="relative flex w-full max-w-sm flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-gold-500 to-gold-400 text-dark-950 shadow-2xl shadow-gold-500/20">
            <span className="text-lg font-black">M</span>
          </div>
          <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.2em] text-gold-400">
            Mockz Espace
          </p>
          <h1 className="mt-1 text-xl font-black tracking-tight text-dark-50">
            {tr(lang, 'Préparation de votre espace…')}
          </h1>
          <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-dark-800">
            <div
              className="h-full rounded-full bg-gold-400 transition-[width] duration-300"
              style={{ width: `${Math.max(4, Math.min(100, progress.percent))}%` }}
            />
          </div>
          <p className="mt-2.5 text-[11px] text-dark-400">
            {progress.label} · {Math.round(progress.percent)} %
          </p>
          <p className="mt-8 text-[10px] text-dark-500">par medz.design</p>
        </div>
      </div>
    );
  }

  if (loadState === 'error' || !snapshot) {
    const studioHref = `${window.location.pathname}?app=space${
      previewId ? `&p=${encodeURIComponent(previewId)}` : ''
    }`;
    return (
      <div className="flex h-full min-h-[100dvh] w-full flex-col items-center justify-center bg-dark-950 px-6 text-center text-dark-50">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10 text-red-300">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.18em] text-gold-400">
          Mockz Espace
        </p>
        <h1 className="mt-1 text-xl font-black tracking-tight text-dark-50">{tr(lang, 'Lien indisponible')}</h1>
        <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-dark-400">{loadError}</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => load(false)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-gold-400 px-4 text-xs font-bold text-dark-950 transition-colors hover:bg-gold-300"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {tr(lang, 'Réessayer')}
          </button>
          <a
            href={studioHref}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-dark-700 px-4 text-xs font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {isPreview ? tr(lang, 'Retour à l’éditeur') : tr(lang, 'Ouvrir Mockz')}
          </a>
        </div>
      </div>
    );
  }

  const studioHref = `${window.location.pathname}?app=space${
    previewId ? `&p=${encodeURIComponent(previewId)}` : ''
  }`;
  if (!view) return null;
  const gate = isPreview ? 'ok' : shareGate(options, { unlocked });
  if (gate === 'expired') {
    return (
      <div className="flex h-full min-h-[100dvh] w-full flex-col items-center justify-center bg-dark-950 px-6 text-center text-dark-50">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
          <Lock className="h-6 w-6" />
        </div>
        <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.18em] text-gold-400">
          Mockz Espace
        </p>
        <h1 className="mt-1 text-xl font-black tracking-tight text-dark-50">{tr(lang, 'Ce lien a expiré')}</h1>
        <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-dark-400">
          {options.expiresAt
            ? `Ce partage n’est plus accessible depuis le ${formatDateTime(options.expiresAt)}.`
            : 'Ce partage n’est plus accessible.'}{' '}
          {tr(lang, 'Demandez un nouveau lien à votre interlocuteur.')}
        </p>
      </div>
    );
  }
  if (gate === 'password') {
    return (
      <div className="flex h-full min-h-[100dvh] w-full flex-col items-center justify-center bg-dark-950 px-6 text-center text-dark-50">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
          <Lock className="h-6 w-6" />
        </div>
        <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.18em] text-gold-400">
          Mockz Espace
        </p>
        <h1 className="mt-1 text-xl font-black tracking-tight text-dark-50">
          {tr(lang, 'Espace protégé')}
        </h1>
        <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-dark-400">
          {tr(lang, 'Saisissez le mot de passe communiqué avec le lien pour ouvrir « {name} ».', { name: view.name || tr(lang, 'votre espace') })}
        </p>
        <form
          className="mt-5 w-full max-w-xs space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (verifySharePassword(passwordInput, options.passwordHash)) {
              setUnlocked(true);
              setPasswordError(null);
              try {
                sessionStorage.setItem(`mockz_share_unlocked_${shareId}`, '1');
              } catch {
                /* ignore */
              }
            } else {
              setPasswordError(tr(lang, 'Mot de passe incorrect.'));
            }
          }}
        >
          <input
            type="password"
            autoFocus
            aria-label="Mot de passe"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder={tr(lang, 'Mot de passe')}
            className="w-full rounded-xl border border-dark-700/70 bg-dark-900 px-3 py-2.5 text-sm text-dark-50 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
          />
          {passwordError && (
            <p role="alert" className="text-[11px] font-semibold text-red-300">
              {passwordError}
            </p>
          )}
          <button
            type="submit"
            className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-gold-400 text-xs font-bold text-dark-950 transition-colors hover:bg-gold-300"
          >
            {tr(lang, 'Ouvrir l’espace')}
          </button>
        </form>
      </div>
    );
  }
  const canComment = !isPreview && roleCan(options.role, 'comment');
  const canBat = !isPreview && roleCan(options.role, 'bat');
  const canVote = !isPreview && roleCan(options.role, 'vote');
  const canValidate = !isPreview && roleCan(options.role, 'validate');
  const canCopy = !isPreview && roleCan(options.role, 'copy');
  const watermarkBase = `${view.name || 'Mockz'}${view.clientName ? ` · ${view.clientName}` : ''}`;
  const watermarkText =
    options.watermark?.trim() ||
    (!isPreview && (options.role === 'reader' || options.role === 'editor')
      ? watermarkTextForRole(options.role, watermarkBase)
      : '');
  const validationState = validationSummary(validations);
  const voteTally = tallyVotes(votes, variants);
  const displayName = view.name || 'Mon espace';

  const customWelcome =
    (lang === 'en' ? options.messages?.en?.welcome : options.messages?.fr?.welcome) ||
    options.messages?.fr?.welcome ||
    options.messages?.en?.welcome ||
    '';
  const highlightedStep = options.step
    ? CLIENT_STEPS.find((s) => s.id === options.step)?.label ?? null
    : null;
  const langMsgs = portalMessages(lang, options.messages);

  return (
    <div className="client-space relative h-full min-h-[100dvh] w-full overflow-hidden font-sans">
      {!isPreview && (customWelcome || highlightedStep || offlineCache) && (
        <div className="pointer-events-none absolute left-1/2 top-[64px] z-30 w-[min(92vw,420px)] -translate-x-1/2 space-y-1.5">
          {offlineCache && (
            <p
              role="status"
              className="rounded-xl border border-amber-400/40 bg-dark-950/90 px-3 py-2 text-center text-[10px] font-semibold text-amber-300 shadow-lg"
            >
              {langMsgs.offline}
            </p>
          )}
          {highlightedStep && (
            <p className="rounded-xl border border-gold-400/40 bg-dark-950/90 px-3 py-2 text-center text-[10px] font-semibold text-gold-300 shadow-lg">
              {tr(lang, 'Étape mise en avant')} : {highlightedStep}
            </p>
          )}
          {customWelcome && (
            <p className="rounded-xl border border-dark-700/80 bg-dark-950/90 px-3 py-2 text-center text-[10px] leading-relaxed text-dark-200 shadow-lg">
              {customWelcome}
            </p>
          )}
        </div>
      )}
      {/* Scène 3D plein écran */}
      <div className="absolute inset-0">
        <SpaceCanvas
          ref={canvasRef}
          venue={view.venue}
          runs={view.runs}
          stands={view.stands ?? []}
          furniture={view.furniture ?? []}
          freePanels={view.freePanels ?? []}
          annexes={view.annexes}
          droneSettings={view.droneSettings}
          immersionSettings={view.immersionSettings}
          tour={view.tour}
          ambience={view.ambience}
          assetData={assetData}
          showPanelNumbers={false}
          commentMode={commentMode && !isPreview}
          onPickPanelAnchor={handlePickAnchor}
          commentsPins={pins}
          onUserOrbit={handleUserOrbit}
          onTourState={setTourState}
        />
      </div>

      {/* Toast */}
      {toast && (
        <div role="status" aria-live="polite" className="mz-toast">
          <span className="mz-toast-dot" aria-hidden="true">
            <Check strokeWidth={3} />
          </span>
          {toast}
        </div>
      )}

      {/* En-tête flottant courbe */}
      {!tourState && (
        <header className="cs-head">
          <div className="cs-brand">
            <span className="cs-logo" aria-hidden="true">
              M
            </span>
            <div className="cs-title-block">
              <span className="cs-eyebrow">
                {isPreview ? tr(lang, 'Aperçu local') : tr(lang, 'Version {n}', { n: version })}
              </span>
              <h1 className="cs-title">{displayName}</h1>
              <p className="cs-sub">
                {isPreview
                  ? `Mockz Espace${view.clientName ? ` · pour ${view.clientName}` : ''} · visible par vous seulement`
                  : `Mockz Espace${view.clientName ? ` · pour ${view.clientName}` : ''}${
                      publishedAt ? ` · ${formatDateTime(publishedAt)}` : ''
                    }${hasCurrentBat ? ' · BAT validé' : ''}`}
              </p>
            </div>
          </div>

          <div className="cs-head-actions">
            <button
              type="button"
              onClick={changeLang}
              title={lang === 'fr' ? 'Switch to English' : 'Passer en français'}
              aria-label={lang === 'fr' ? 'Switch to English' : 'Passer en français'}
              className="cs-icon"
            >
              {lang === 'fr' ? 'EN' : 'FR'}
            </button>
            {isPreview ? (
              <>
                <a href={studioHref} className="cs-pill cs-hide-sm">
                  <ArrowLeft aria-hidden="true" />
                  {tr(lang, 'Retour à l’éditeur')}
                </a>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
                  aria-label={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
                  className="cs-icon"
                >
                  {isFullscreen ? (
                    <Minimize2 aria-hidden="true" />
                  ) : (
                    <Maximize2 aria-hidden="true" />
                  )}
                </button>
              </>
            ) : (
              <>
                {canComment && (
                  <button
                    type="button"
                    onClick={() => {
                      setCommentMode(false);
                      setDrawerOpen((v) => !v);
                    }}
                    title="Commentaires"
                    aria-label={`Commenter, ${comments.length} commentaire${
                      comments.length > 1 ? 's' : ''
                    }`}
                    className={`cs-pill cs-hide-sm${drawerOpen ? ' is-active' : ''}`}
                  >
                    <MessageCircle aria-hidden="true" />
                    {tr(lang, 'Commenter')}
                    {comments.length > 0 && <b className="cs-count">{comments.length}</b>}
                  </button>
                )}

                {canValidate && (
                  <button
                    type="button"
                    onClick={() => setValidationsOpen(true)}
                    title="Valider les étapes"
                    aria-label={`Valider les étapes, ${validationState.done} sur ${validationState.total}`}
                    className={`cs-pill cs-hide-sm${validationState.done === validationState.total ? ' is-ok' : ''}`}
                  >
                    <CheckCircle2 aria-hidden="true" />
                    {tr(lang, 'Étapes')} {validationState.done}/{validationState.total}
                  </button>
                )}

                {canBat && (
                  <button
                    type="button"
                    onClick={() => setBatOpen(true)}
                    title="Bon à tirer"
                    aria-label={hasCurrentBat ? 'BAT validé, voir le reçu' : 'Valider le bon à tirer'}
                    className={`cs-pill cs-hide-sm${hasCurrentBat ? ' is-ok' : ''}`}
                  >
                    <CheckCircle2 aria-hidden="true" />
                    {hasCurrentBat ? tr(lang, 'BAT validé') : tr(lang, 'Valider le BAT')}
                  </button>
                )}

                {canCopy && (
                  <button
                    type="button"
                    onClick={copyEditableProject}
                    title="Télécharger la copie éditable du projet"
                    className="cs-pill cs-hide-sm"
                  >
                    <Download aria-hidden="true" />
                    {tr(lang, 'Copie éditable')}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshBusy}
                  title="Actualiser l’espace"
                  aria-label="Actualiser l’espace"
                  className="cs-icon"
                >
                  <RefreshCw
                    className={refreshBusy ? 'animate-spin' : undefined}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
                  aria-label={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
                  className="cs-icon"
                >
                  {isFullscreen ? (
                    <Minimize2 aria-hidden="true" />
                  ) : (
                    <Maximize2 aria-hidden="true" />
                  )}
                </button>

                {hasTour && (
                  <button
                    type="button"
                    onClick={startTour}
                    title="Lancer le parcours POV"
                    className="cs-primary cs-hide-sm"
                  >
                    <Play aria-hidden="true" />
                    {tr(lang, 'Parcours')}
                  </button>
                )}
              </>
            )}
          </div>
        </header>
      )}

      {/* Barre de vues */}
      {!tourState && (
        <div className="cs-views">
          <ViewsBar
            active={viewKind}
            activeSavedId={activeSavedId}
            onChange={handleSetView}
            savedViews={view.views}
            onApplySaved={handleApplySaved}
            labeled
            lang={lang}
          />
        </div>
      )}

      {/* Bandeau mode commentaire (épinglage) */}
      {commentMode && !isPreview && !tourState && (
        <div className="cs-comment-banner">
          <MapPin aria-hidden="true" />
          <p>
            {pickMiss ? (
              <span className="is-error">{tr(lang, 'Touchez un panneau (pas un mur).')}</span>
            ) : (
              tr(lang, 'Touchez un panneau pour y accrocher votre commentaire.')
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              setCommentMode(false);
              setDrawerOpen(true);
            }}
            className="cs-banner-btn"
          >
            {tr(lang, 'Général')}
          </button>
          <button
            type="button"
            onClick={() => setCommentMode(false)}
            className="cs-banner-btn is-ghost"
          >
            Annuler
          </button>
        </div>
      )}

      {/* Accueil de première visite */}
      {snapshot && loadState === 'ready' && welcomeOpen && !tourState && !drawerOpen && (
        <div
          className="cs-welcome"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cs-welcome-title"
        >
          <span className="cs-eyebrow">Bienvenue</span>
          <h2 id="cs-welcome-title">{tr(lang, 'Votre maquette en 3D')}</h2>
          <ul>
            <li>{tr(lang, 'Glissez pour tourner autour de l’espace, pincez ou molette pour zoomer.')}</li>
            <li>{tr(lang, 'Choisissez une vue dans la barre : Perspective, Entrée, Drone.')}</li>
            <li>{tr(lang, 'Commentez un panneau, puis validez le bon à tirer quand tout vous convient.')}</li>
          </ul>
          <button type="button" className="cs-welcome-ok" onClick={dismissWelcome}>
            {tr(lang, 'Compris, voir la maquette')}
          </button>
        </div>
      )}

      {/* Astuce */}
      {!tourState && hintVisible && !drawerOpen && (
        <div className="cs-hint">
          {isTouch ? 'Glissez pour explorer · Pincez pour zoomer' : 'Glissez pour explorer · Molette pour zoomer'}
        </div>
      )}

      {/* Barre d'actions mobile : BAT, commentaires, parcours, retour aperçu */}
      {!tourState && !drawerOpen && !commentMode && !draftComment && (
        <div className="cs-dock">
          {isPreview ? (
            <>
              {hasTour && (
                <div className="cs-dock-row">
                  <button type="button" className="cs-dock-btn" onClick={startTour}>
                    <Play aria-hidden="true" />
                    {tr(lang, 'Parcours')}
                  </button>
                </div>
              )}
              <a href={studioHref} className="cs-dock-main">
                <ArrowLeft aria-hidden="true" />
                {tr(lang, 'Retour à l’éditeur')}
              </a>
            </>
          ) : (
            <>
              <div className="cs-dock-row">
                {canComment && (
                  <button
                    type="button"
                    className="cs-dock-btn"
                    onClick={() => {
                      setCommentMode(false);
                      setDrawerOpen(true);
                    }}
                  >
                    <MessageCircle aria-hidden="true" />
                    {tr(lang, 'Commenter')}
                    {comments.length > 0 && <b className="cs-count">{comments.length}</b>}
                  </button>
                )}
                {canValidate && (
                  <button
                    type="button"
                    className="cs-dock-btn"
                    onClick={() => setValidationsOpen(true)}
                  >
                    <CheckCircle2 aria-hidden="true" />
                    {tr(lang, 'Étapes')} {validationState.done}/{validationState.total}
                  </button>
                )}
                {hasTour && (
                  <button type="button" className="cs-dock-btn" onClick={startTour}>
                    <Play aria-hidden="true" />
                    {tr(lang, 'Parcours')}
                  </button>
                )}
              </div>
              {canBat && (
                <button
                  type="button"
                  className={`cs-dock-main${hasCurrentBat ? ' is-ok' : ''}`}
                  onClick={() => setBatOpen(true)}
                >
                  <CheckCircle2 aria-hidden="true" />
                  {hasCurrentBat ? 'BAT validé' : 'Valider le bon à tirer'}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* HUD de parcours */}
      {tourState && (
        <TourHud
          state={tourState}
          onToggle={() => canvasRef.current?.tourControl('toggle')}
          onPrev={() => canvasRef.current?.tourControl('prev')}
          onNext={() => canvasRef.current?.tourControl('next')}
          onReplay={() => canvasRef.current?.tourControl('replay')}
          onExit={stopTour}
        />
      )}

      {/* Drawer commentaires */}
      {canComment && !tourState && (
        <SpaceCommentsDrawer
          lang={lang}
          open={drawerOpen && !draftComment}
          onClose={() => setDrawerOpen(false)}
          comments={comments}
          runs={view.runs}
          canComment={canComment}
          picking={commentMode}
          busy={commentBusy}
          defaultAuthor={commentAuthor}
          onStartPinned={startPinnedComment}
          onAddGeneral={addGeneralComment}
        />
      )}

      {/* Compositeur de commentaire épinglé */}
      {draftComment && (
        <div
          className="mz-share-modal fixed inset-0 z-[55] flex items-end justify-center bg-black/55 p-3 backdrop-blur-sm sm:items-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Nouveau commentaire"
          onClick={(e) => {
            if (e.target === e.currentTarget && !commentBusy) setDraftComment(null);
          }}
        >
          <div className="cs-composer w-full max-w-md rounded-3xl border border-dark-700/70 bg-dark-900 p-5 shadow-2xl shadow-black/60">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
                  {tr(lang, 'Nouveau commentaire')}
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-[12px] font-bold text-dark-50">
                  <MapPin className="h-3.5 w-3.5 text-gold-400" />
                  {draftComment.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDraftComment(null)}
                disabled={commentBusy}
                className="h-8 rounded-lg border border-dark-800 px-2.5 text-[10px] font-semibold text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100 disabled:opacity-40"
              >
                {tr(lang, 'Annuler')}
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="text-[11px] font-semibold text-dark-300">{tr(lang, 'Votre nom')}</span>
                <input
                  type="text"
                  value={commentAuthor}
                  maxLength={40}
                  onChange={(e) => setCommentAuthor(e.target.value)}
                  placeholder={tr(lang, 'Optionnel')}
                  className="mt-1.5 w-full rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2 text-xs font-semibold text-dark-100 outline-none placeholder:font-normal placeholder:text-dark-500 focus:border-gold-400/60"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-dark-300">{tr(lang, 'Commentaire')}</span>
                <textarea
                  value={commentText}
                  maxLength={500}
                  rows={3}
                  autoFocus
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={tr(lang, 'Votre remarque sur ce panneau…')}
                  className="mt-1.5 w-full resize-none rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2.5 text-xs leading-relaxed text-dark-100 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
                />
              </label>
            </div>

            {commentError && (
              <p role="alert" className="mt-2.5 text-[10px] font-medium text-red-300">
                {commentError}
              </p>
            )}

            <button
              type="button"
              onClick={submitPinnedComment}
              disabled={commentBusy || !commentText.trim()}
              className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gold-400 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-colors hover:bg-gold-300 disabled:cursor-default disabled:opacity-40"
            >
              {commentBusy ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-dark-950/30 border-t-dark-950" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {tr(lang, 'Envoyer le commentaire')}
            </button>
          </div>
        </div>
      )}

      {/* Filigrane du lien client */}
      {watermarkText && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[40] flex select-none items-center justify-center overflow-hidden"
        >
          <div className="flex w-[180%] flex-wrap items-center justify-center gap-x-16 gap-y-10 opacity-[0.13] -rotate-[24deg]">
            {Array.from({ length: 28 }).map((_, i) => (
              <span
                key={i}
                className="whitespace-nowrap text-[13px] font-black uppercase tracking-[0.2em] text-white"
              >
                {watermarkText}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Variantes A/B/C et vote */}
      {variants.length > 0 && !tourState && !welcomeOpen && (
        <div className="fixed bottom-[92px] left-1/2 z-[45] flex max-w-[94vw] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-dark-700/70 bg-dark-950/85 px-2 py-1.5 text-[10px] font-bold text-dark-100 shadow-xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => {
              setActiveVariantId(null);
              setDrawerOpen(false);
              setDraftComment(null);
              showToast(tr(lang, 'Version publiée affichée'));
            }}
            className={`rounded-lg px-2 py-1.5 transition-colors ${
              activeVariantId === null ? 'bg-gold-400 text-dark-950' : 'text-dark-300 hover:bg-dark-800'
            }`}
          >
            {tr(lang, 'Publiée')}
          </button>
          {variants.map((v, index) => (
            <button
              key={v.id}
              type="button"
              title={v.name}
              onClick={() => {
                setActiveVariantId(v.id);
                setDrawerOpen(false);
                setDraftComment(null);
                showToast(tr(lang, 'Variante {letter} affichée', { letter: variantLetter(index) }));
              }}
              className={`max-w-[130px] truncate rounded-lg px-2 py-1.5 transition-colors ${
                activeVariantId === v.id
                  ? 'bg-gold-400 text-dark-950'
                  : 'text-dark-300 hover:bg-dark-800'
              }`}
            >
              {variantLetter(index)} · {v.name}
            </button>
          ))}
          {activeVariant && canVote && (
            <button
              type="button"
              onClick={() => submitVote(activeVariant.id)}
              className="rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 py-1.5 text-gold-400 transition-colors hover:bg-gold-400/20"
            >
              {tr(lang, 'Voter pour')} {variantLetter(variants.findIndex((v) => v.id === activeVariant.id))} (
              {voteTally.find((x) => x.variantId === activeVariant.id)?.count ?? 0})
            </button>
          )}
        </div>
      )}

      {/* Validation par étape */}
      {canValidate && validationsOpen && (
        <div
          className="fixed inset-0 z-[56] flex items-end justify-center bg-black/55 p-3 backdrop-blur-sm sm:items-center sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Validation par étape"
          onClick={(e) => {
            if (e.target === e.currentTarget) setValidationsOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-3xl border border-dark-700/70 bg-dark-900 p-5 shadow-2xl shadow-black/60">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
                  {tr(lang, 'Validation par étape')}
                </p>
                <p className="mt-1 text-[12px] font-bold text-dark-50">
                  {tr(lang, '{done} sur {total} étapes validées', { done: validationState.done, total: validationState.total })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setValidationsOpen(false)}
                className="h-8 rounded-lg border border-dark-800 px-2.5 text-[10px] font-semibold text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100"
              >
                {tr(lang, 'Fermer')}
              </button>
            </div>
            <label className="mt-4 block">
              <span className="text-[11px] font-semibold text-dark-300">{tr(lang, 'Votre nom')}</span>
              <input
                type="text"
                value={commentAuthor}
                maxLength={40}
                onChange={(e) => setCommentAuthor(e.target.value)}
                placeholder={tr(lang, 'Optionnel')}
                className="mt-1.5 w-full rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2 text-xs font-semibold text-dark-100 outline-none placeholder:font-normal placeholder:text-dark-500 focus:border-gold-400/60"
              />
            </label>
            <ul className="mt-4 space-y-2">
              {CLIENT_STEPS.map((step) => {
                const done = validations.find((v) => v.step === step.id);
                return (
                  <li
                    key={step.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-dark-800 bg-dark-950/60 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-bold text-dark-50">{step.label}</p>
                      <p className="mt-0.5 text-[10px] text-dark-400">
                        {done
                          ? `${tr(lang, 'Validée par')} ${done.author} · ${formatDateTime(done.validatedAt)}`
                          : tr(lang, 'En attente de validation')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => validateStep(step.id)}
                      className={`h-8 flex-shrink-0 rounded-lg px-2.5 text-[10px] font-bold transition-colors ${
                        done
                          ? 'border border-emerald-400/40 bg-emerald-400/10 text-emerald-300'
                          : 'bg-gold-400 text-dark-950 hover:bg-gold-300'
                      }`}
                    >
                      {done ? tr(lang, 'Validée') : tr(lang, 'Valider')}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 rounded-2xl border border-dark-800 bg-dark-950/60 p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-dark-400">
                {tr(lang, 'Signature et consentement')}
              </p>
              <textarea
                aria-label="Texte de consentement"
                value={consentTextDraft}
                maxLength={400}
                rows={2}
                onChange={(e) => setConsentTextDraft(e.target.value)}
                className="mt-2 w-full resize-none rounded-xl border border-dark-700/70 bg-dark-950/70 px-2.5 py-2 text-[10px] leading-relaxed text-dark-200 outline-none focus:border-gold-400/60"
              />
              <div className="mt-2">
                <SignaturePad
                  value={signatureDraft || consent?.signatureDataUrl || null}
                  onChange={(url) => setSignatureDraft(url)}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] text-dark-400">
                  {consent
                    ? `${tr(lang, 'Consentement enregistré le')} ${formatDateTime(consent.at)}`
                    : tr(lang, 'Aucun consentement signé pour le moment.')}
                </span>
                <button
                  type="button"
                  onClick={() => void saveConsent()}
                  className="h-8 rounded-lg border border-gold-400/50 bg-gold-400/10 px-2.5 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
                >
                  {tr(lang, 'Enregistrer le consentement')}
                </button>
              </div>
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-dark-400">
              {tr(lang, 'Chaque étape validée est enregistrée avec votre nom et l’heure, et reprise dans le récapitulatif des retours.')}
            </p>
          </div>
        </div>
      )}

      {/* BAT */}
      {canBat && (
        <SpaceBatModal
          lang={lang}
          open={batOpen}
          snapshot={view}
          version={version}
          publishedAt={publishedAt}
          approval={bat}
          onSubmit={submitBat}
          onClose={() => setBatOpen(false)}
        />
      )}
    </div>
  );
}

export default ClientSpaceApp;

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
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
  CommentAnchor,
  SpaceBatApproval,
  SpaceComment,
  SpaceCommentPin,
  SpaceShare,
  SpaceSnapshot
} from './types';
import { StudioView, ViewKind } from './geometry/views';
import {
  loadShare,
  loadClientAssets,
  shareAssetIds,
  updateShareBAT,
  updateShareComments
} from './cloud/share';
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

  const canvasRef = useRef<SpaceCanvasHandle>(null);
  const loadTokenRef = useRef(0);
  const assetDataRef = useRef<Record<string, string>>({});
  const readyRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [progress, setProgress] = useState({ percent: 4, label: 'Préparation de votre espace…' });

  const [snapshot, setSnapshot] = useState<SpaceSnapshot | null>(null);
  const [, setShare] = useState<SpaceShare | null>(null);
  const [version, setVersion] = useState(1);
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
        const sh = await loadShare(shareId);
        if (!sh) {
          throw new Error('Ce lien n’existe pas ou la publication n’est plus disponible.');
        }
        if (token !== loadTokenRef.current) return;
        setShare(sh);
        setSnapshot(sh.snapshot);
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
    if (readyRef.current) showToast('Espace actualisé');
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
      const loc = findPanelLocation(snapshot.runs, hit.panelId);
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
    [snapshot]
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
      const created: SpaceComment = {
        id: makeId('cmt'),
        author,
        text,
        createdAt: new Date().toISOString(),
        target: { kind: 'panel', anchor: draftComment.anchor },
        resolved: false,
        replies: []
      };
      await persistComment(created);
      try {
        localStorage.setItem(CLIENT_NAME_KEY, author);
      } catch {
        /* ignore */
      }
      setDraftComment(null);
      setCommentText('');
      showToast('Commentaire ajouté');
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
        replies: []
      };
      await persistComment(created);
      try {
        localStorage.setItem(CLIENT_NAME_KEY, cleanAuthor);
      } catch {
        /* ignore */
      }
      showToast('Commentaire ajouté');
    },
    [persistComment, showToast]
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
    },
    [shareId, isPreview, version]
  );

  const hasCurrentBat = !!bat && bat.version === version;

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
            Préparation de votre espace…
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
        <h1 className="mt-1 text-xl font-black tracking-tight text-dark-50">Lien indisponible</h1>
        <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-dark-400">{loadError}</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => load(false)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-gold-400 px-4 text-xs font-bold text-dark-950 transition-colors hover:bg-gold-300"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Réessayer
          </button>
          <a
            href={studioHref}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-dark-700 px-4 text-xs font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {isPreview ? 'Retour à l’éditeur' : 'Ouvrir Mockz'}
          </a>
        </div>
      </div>
    );
  }

  const studioHref = `${window.location.pathname}?app=space${
    previewId ? `&p=${encodeURIComponent(previewId)}` : ''
  }`;
  const displayName = snapshot.name || 'Mon espace';

  return (
    <div className="client-space relative h-full min-h-[100dvh] w-full overflow-hidden font-sans">
      {/* Scène 3D plein écran */}
      <div className="absolute inset-0">
        <SpaceCanvas
          ref={canvasRef}
          venue={snapshot.venue}
          runs={snapshot.runs}
          stands={snapshot.stands ?? []}
          furniture={snapshot.furniture ?? []}
          freePanels={snapshot.freePanels ?? []}
          annexes={snapshot.annexes}
          droneSettings={snapshot.droneSettings}
          immersionSettings={snapshot.immersionSettings}
          tour={snapshot.tour}
          ambience={snapshot.ambience}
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
                {isPreview ? 'Aperçu local' : `Version ${version}`}
              </span>
              <h1 className="cs-title">{displayName}</h1>
              <p className="cs-sub">
                {isPreview
                  ? `Mockz Espace${snapshot.clientName ? ` · pour ${snapshot.clientName}` : ''} · visible par vous seulement`
                  : `Mockz Espace${snapshot.clientName ? ` · pour ${snapshot.clientName}` : ''}${
                      publishedAt ? ` · ${formatDateTime(publishedAt)}` : ''
                    }${hasCurrentBat ? ' · BAT validé' : ''}`}
              </p>
            </div>
          </div>

          <div className="cs-head-actions">
            {isPreview ? (
              <>
                <a href={studioHref} className="cs-pill cs-hide-sm">
                  <ArrowLeft aria-hidden="true" />
                  Retour à l’éditeur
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
                  Commenter
                  {comments.length > 0 && <b className="cs-count">{comments.length}</b>}
                </button>

                <button
                  type="button"
                  onClick={() => setBatOpen(true)}
                  title="Bon à tirer"
                  aria-label={hasCurrentBat ? 'BAT validé, voir le reçu' : 'Valider le bon à tirer'}
                  className={`cs-pill cs-hide-sm${hasCurrentBat ? ' is-ok' : ''}`}
                >
                  <CheckCircle2 aria-hidden="true" />
                  {hasCurrentBat ? 'BAT validé' : 'Valider le BAT'}
                </button>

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
                    Parcours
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
            savedViews={snapshot.views}
            onApplySaved={handleApplySaved}
            labeled
          />
        </div>
      )}

      {/* Bandeau mode commentaire (épinglage) */}
      {commentMode && !isPreview && !tourState && (
        <div className="cs-comment-banner">
          <MapPin aria-hidden="true" />
          <p>
            {pickMiss ? (
              <span className="is-error">Touchez un panneau (pas un mur).</span>
            ) : (
              'Touchez un panneau pour y accrocher votre commentaire.'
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
            Général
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
          <h2 id="cs-welcome-title">Votre maquette en 3D</h2>
          <ul>
            <li>Glissez pour tourner autour de l’espace, pincez ou molette pour zoomer.</li>
            <li>Choisissez une vue dans la barre : Perspective, Entrée, Drone.</li>
            <li>Commentez un panneau, puis validez le bon à tirer quand tout vous convient.</li>
          </ul>
          <button type="button" className="cs-welcome-ok" onClick={dismissWelcome}>
            Compris, voir la maquette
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
                    Parcours
                  </button>
                </div>
              )}
              <a href={studioHref} className="cs-dock-main">
                <ArrowLeft aria-hidden="true" />
                Retour à l’éditeur
              </a>
            </>
          ) : (
            <>
              <div className="cs-dock-row">
                <button
                  type="button"
                  className="cs-dock-btn"
                  onClick={() => {
                    setCommentMode(false);
                    setDrawerOpen(true);
                  }}
                >
                  <MessageCircle aria-hidden="true" />
                  Commenter
                  {comments.length > 0 && <b className="cs-count">{comments.length}</b>}
                </button>
                {hasTour && (
                  <button type="button" className="cs-dock-btn" onClick={startTour}>
                    <Play aria-hidden="true" />
                    Parcours
                  </button>
                )}
              </div>
              <button
                type="button"
                className={`cs-dock-main${hasCurrentBat ? ' is-ok' : ''}`}
                onClick={() => setBatOpen(true)}
              >
                <CheckCircle2 aria-hidden="true" />
                {hasCurrentBat ? 'BAT validé' : 'Valider le bon à tirer'}
              </button>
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
      {!isPreview && !tourState && (
        <SpaceCommentsDrawer
          open={drawerOpen && !draftComment}
          onClose={() => setDrawerOpen(false)}
          comments={comments}
          runs={snapshot.runs}
          canComment={!isPreview}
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
                  Nouveau commentaire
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
                Annuler
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="text-[11px] font-semibold text-dark-300">Votre nom</span>
                <input
                  type="text"
                  value={commentAuthor}
                  maxLength={40}
                  onChange={(e) => setCommentAuthor(e.target.value)}
                  placeholder="Optionnel"
                  className="mt-1.5 w-full rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2 text-xs font-semibold text-dark-100 outline-none placeholder:font-normal placeholder:text-dark-500 focus:border-gold-400/60"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-dark-300">Commentaire</span>
                <textarea
                  value={commentText}
                  maxLength={500}
                  rows={3}
                  autoFocus
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Votre remarque sur ce panneau…"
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
              Envoyer le commentaire
            </button>
          </div>
        </div>
      )}

      {/* BAT */}
      {!isPreview && (
        <SpaceBatModal
          open={batOpen}
          snapshot={snapshot}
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

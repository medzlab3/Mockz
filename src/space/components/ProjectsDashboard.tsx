import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  Check,
  Circle as CircleIcon,
  Cloud,
  Copy,
  Download,
  FileJson,
  FolderOpen,
  HardDrive,
  Loader2,
  Pencil,
  Pentagon,
  Plus,
  RefreshCw,
  RectangleHorizontal,
  Search,
  Square as SquareIcon,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { SpaceProject } from '../types';
import { getRoomBounds, resolveVenue } from '../geometry/room';
import { getAnnexBounds, getSceneBounds, resolveAnnex } from '../geometry/annexes';
import { layoutRun } from '../geometry/panels';
import {
  createSpaceProject,
  deleteSpaceProject,
  duplicateSpaceProject,
  listSpaceProjects,
  loadDraft,
  renameSpaceProject,
  SpaceProjectSummary,
  updateSpaceProjectClient
} from '../state/projectStore';
import {
  buildProjectBundle,
  downloadProjectBundle,
  importProjectBundle
} from '../state/projectFiles';
import {
  clearDeletedProject,
  formatWorkspaceKey,
  loadWorkspaceProfile,
  markProjectDeleted,
  removeProjectFromCloud,
  syncAllWorkspace,
  WorkspaceProfile
} from '../cloud/workspace';
import { WorkspaceModal } from './WorkspaceModal';
import { formatDateTime } from '../utils/format';

const fmt = (value: number, decimals = 2) =>
  value.toLocaleString('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
    useGrouping: false
  });

const SHAPE_META: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  rect: { label: 'Rectangle', icon: RectangleHorizontal },
  square: { label: 'Carré', icon: SquareIcon },
  circle: { label: 'Cercle', icon: CircleIcon },
  polygon: { label: 'Polygone', icon: Pentagon }
};

function relativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'à l’instant';
  if (diff < 3_600_000) return `il y a ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000) return `il y a ${Math.floor(diff / 3_600_000)} h`;
  if (diff < 172_800_000) return 'hier';
  return new Date(iso).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function projectDims(project: SpaceProject | null): { dims: string; area: number } {
  if (!project) return { dims: '', area: 0 };
  try {
    const rv = resolveVenue(project.venue);
    if (rv.shape === 'circle') return { dims: `Ø ${fmt(rv.radius * 2, 1)} m`, area: rv.area };
    return { dims: `${fmt(rv.width, 1)} × ${fmt(rv.depth, 1)} m`, area: rv.area };
  } catch {
    return { dims: '', area: project.venue?.area || 0 };
  }
}

/** Aperçu plan simplifié du projet (contour de salle + panneaux + éléments). */
export const ProjectPlanPreview: React.FC<{ project: SpaceProject | null }> = ({ project }) => {
  const drawing = useMemo(() => {
    if (!project) return null;
    try {
      const rv = resolveVenue(project.venue);
      const mainBounds = getRoomBounds(rv);
      const b = getSceneBounds(project.venue, project.annexes ?? []);
      const W = 160;
      const H = 104;
      const pad = 14;
      const spanX = Math.max(0.8, b.maxX - b.minX);
      const spanZ = Math.max(0.8, b.maxZ - b.minZ);
      const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanZ);
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;
      const map = (x: number, z: number): [number, number] => [
        W / 2 + (x - cx) * scale,
        H / 2 + (z - cz) * scale
      ];
      const outline:
        | { kind: 'polygon'; points: string }
        | { kind: 'rect'; x: number; y: number; w: number; h: number }
        | { kind: 'circle'; cx: number; cy: number; r: number } =
        rv.shape === 'circle'
          ? {
              kind: 'circle',
              cx: map((mainBounds.minX + mainBounds.maxX) / 2, 0)[0],
              cy: map(0, (mainBounds.minZ + mainBounds.maxZ) / 2)[1],
              r: rv.radius * scale
            }
          : rv.shape === 'polygon' && rv.polygonPoints
            ? {
                kind: 'polygon',
                points: rv.polygonPoints
                  .map((p) => map(p.x, p.z).join(','))
                  .join(' ')
              }
            : {
                kind: 'rect',
                x: map(mainBounds.minX, mainBounds.minZ)[0],
                y: map(mainBounds.minX, mainBounds.minZ)[1],
                w: (mainBounds.maxX - mainBounds.minX) * scale,
                h: (mainBounds.maxZ - mainBounds.minZ) * scale
              };
      const annexOutlines = (project.annexes ?? []).map((annex) => {
        const arv = resolveAnnex(annex);
        if (arv.shape === 'circle') {
          const [acx, acy] = map(annex.x, annex.z);
          return { kind: 'circle' as const, cx: acx, cy: acy, r: arv.radius * scale };
        }
        if (arv.shape === 'polygon' && arv.polygonPoints) {
          return {
            kind: 'polygon' as const,
            points: arv.polygonPoints
              .map((p) => map(p.x + annex.x, p.z + annex.z).join(','))
              .join(' ')
          };
        }
        const ab = getAnnexBounds(annex);
        const [ax, ay] = map(ab.minX, ab.minZ);
        return {
          kind: 'rect' as const,
          x: Math.min(ax, map(ab.maxX, ab.maxZ)[0]),
          y: Math.min(ay, map(ab.maxX, ab.maxZ)[1]),
          w: (ab.maxX - ab.minX) * scale,
          h: (ab.maxZ - ab.minZ) * scale
        };
      });
      const panels: Array<{ x: number; y: number }> = [];
      for (const run of project.runs || []) {
        try {
          const layout = layoutRun(rv, run);
          for (const p of layout.placed.slice(0, 160)) {
            const [px, py] = map(p.x, p.z);
            panels.push({ x: px, y: py });
          }
        } catch {
          /* run ignoré */
        }
      }
      const dots: Array<{ x: number; y: number }> = [];
      for (const item of [...(project.furniture || []), ...(project.freePanels || [])]) {
        const [px, py] = map(item.x, item.z);
        dots.push({ x: px, y: py });
      }
      for (const stand of project.stands || []) {
        const [px, py] = map(stand.x, stand.z);
        dots.push({ x: px, y: py });
      }
      return { W, H, outline, annexOutlines, panels, dots };
    } catch {
      return null;
    }
  }, [project]);

  if (!drawing) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <Box className="h-8 w-8 text-dark-700" />
      </div>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${drawing.W} ${drawing.H}`}
      className="h-full w-full"
      role="img"
      aria-label="Aperçu du plan"
    >
      {drawing.outline.kind === 'circle' ? (
        <circle
          cx={drawing.outline.cx}
          cy={drawing.outline.cy}
          r={drawing.outline.r}
          fill="rgba(255,195,0,0.07)"
          stroke="#7a6844"
          strokeWidth={1.4}
        />
      ) : drawing.outline.kind === 'polygon' ? (
        <polygon
          points={drawing.outline.points}
          fill="rgba(255,195,0,0.07)"
          stroke="#7a6844"
          strokeWidth={1.4}
          strokeLinejoin="round"
        />
      ) : (
        <rect
          x={drawing.outline.x}
          y={drawing.outline.y}
          width={drawing.outline.w}
          height={drawing.outline.h}
          fill="rgba(255,195,0,0.07)"
          stroke="#7a6844"
          strokeWidth={1.4}
        />
      )}
      {drawing.annexOutlines.map((a, i) =>
        a.kind === 'circle' ? (
          <circle
            key={`a${i}`}
            cx={a.cx}
            cy={a.cy}
            r={a.r}
            fill="rgba(255,195,0,0.035)"
            stroke="#7a6844"
            strokeWidth={1.1}
            strokeDasharray="3 3"
          />
        ) : a.kind === 'polygon' ? (
          <polygon
            key={`a${i}`}
            points={a.points}
            fill="rgba(255,195,0,0.035)"
            stroke="#7a6844"
            strokeWidth={1.1}
            strokeDasharray="3 3"
          />
        ) : (
          <rect
            key={`a${i}`}
            x={a.x}
            y={a.y}
            width={a.w}
            height={a.h}
            fill="rgba(255,195,0,0.035)"
            stroke="#7a6844"
            strokeWidth={1.1}
            strokeDasharray="3 3"
          />
        )
      )}
      {drawing.panels.map((p, i) => (
        <circle key={`p${i}`} cx={p.x} cy={p.y} r={1.5} fill="#ffc300" opacity={0.92} />
      ))}
      {drawing.dots.map((d, i) => (
        <circle key={`d${i}`} cx={d.x} cy={d.y} r={1.25} fill="#e7d9b8" opacity={0.75} />
      ))}
    </svg>
  );
};

interface ProjectFormState {
  mode: 'create' | 'edit';
  id?: string;
  name: string;
  clientName: string;
}

export const ProjectsDashboard: React.FC = () => {
  const [projects, setProjects] = useState<SpaceProjectSummary[]>(() => listSpaceProjects());
  const [workspace, setWorkspace] = useState<WorkspaceProfile | null>(() => loadWorkspaceProfile());
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [form, setForm] = useState<ProjectFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SpaceProjectSummary | null>(null);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [toastError, setToastError] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncLabel, setSyncLabel] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimer = useRef<number | null>(null);

  const homeHref = typeof window !== 'undefined' ? window.location.pathname : '/';

  const showToast = useCallback((message: string, isError = false) => {
    setToast(message);
    setToastError(isError);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  // Échap ferme les modales locales (création/édition, suppression)
  useEffect(() => {
    if (!form && !deleteTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (form) setForm(null);
      if (deleteTarget) setDeleteTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [form, deleteTarget]);

  const refresh = useCallback(() => {
    setProjects(listSpaceProjects());
  }, []);

  const drafts = useMemo(() => {
    const map = new Map<string, SpaceProject | null>();
    for (const summary of projects) map.set(summary.id, loadDraft(summary.id));
    return map;
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.clientName || '').toLowerCase().includes(q) ||
        p.shape.toLowerCase().includes(q)
    );
  }, [projects, search]);

  const openProject = useCallback((id: string) => {
    window.location.href = `${window.location.pathname}?app=space&p=${encodeURIComponent(id)}`;
  }, []);

  const runSync = useCallback(async () => {
    if (!loadWorkspaceProfile()) return;
    setSyncBusy(true);
    setSyncLabel('Synchronisation…');
    try {
      const res = await syncAllWorkspace((label) => setSyncLabel(label));
      refresh();
      setWorkspace(loadWorkspaceProfile());
      const parts: string[] = [];
      if (res.pulled > 0) parts.push(`${res.pulled} récupéré${res.pulled > 1 ? 's' : ''}`);
      if (res.pushed > 0) parts.push(`${res.pushed} envoyé${res.pushed > 1 ? 's' : ''}`);
      showToast(parts.length > 0 ? `Synchronisé · ${parts.join(', ')}` : 'Espace déjà à jour');
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      const message = /failed to fetch|networkerror|load failed/i.test(raw)
        ? 'Synchronisation impossible : vérifiez votre connexion.'
        : raw || 'Synchronisation impossible.';
      showToast(message, true);
      throw err;
    } finally {
      setSyncBusy(false);
      setSyncLabel('');
    }
  }, [refresh, showToast]);

  const handleCreateSubmit = (name: string, clientName: string) => {
    const project = createSpaceProject(name || 'Nouveau projet', clientName);
    setForm(null);
    openProject(project.id);
  };

  const handleEditSubmit = (id: string, name: string, clientName: string) => {
    renameSpaceProject(id, name);
    updateSpaceProjectClient(id, clientName);
    refresh();
    setForm(null);
    showToast('Projet mis à jour');
  };

  const handleDuplicate = async (id: string) => {
    setActionId(id);
    try {
      const newId = duplicateSpaceProject(id);
      refresh();
      if (newId) showToast('Copie créée');
      if (loadWorkspaceProfile()) runSync().catch(() => undefined);
    } finally {
      setActionId(null);
    }
  };

  const handleExport = async (id: string) => {
    setActionId(id);
    try {
      const draft = loadDraft(id);
      if (!draft) {
        showToast('Projet introuvable', true);
        return;
      }
      const bundle = await buildProjectBundle(draft);
      downloadProjectBundle(bundle);
      showToast(
        bundle.assets.length > 0
          ? `Sauvegarde exportée avec ${bundle.assets.length} visuel${bundle.assets.length > 1 ? 's' : ''}`
          : 'Sauvegarde exportée'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export impossible', true);
    } finally {
      setActionId(null);
    }
  };

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
    setImportBusy(true);
    try {
      const text = await file.text();
      const project = await importProjectBundle(text);
      refresh();
      showToast(`« ${project.name} » importé`);
      if (loadWorkspaceProfile()) runSync().catch(() => undefined);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import impossible', true);
    } finally {
      setImportBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    const name = deleteTarget.name;
    deleteSpaceProject(id);
    setDeleteTarget(null);
    refresh();
    if (loadWorkspaceProfile()) {
      markProjectDeleted(id);
      try {
        await removeProjectFromCloud(id);
        clearDeletedProject(id);
      } catch {
        /* la suppression sera propagée à la prochaine synchro */
      }
      setWorkspace(loadWorkspaceProfile());
    }
    showToast(`« ${name} » supprimé de cet appareil`);
  };

  const handleConnected = async (_profile: WorkspaceProfile) => {
    setWorkspace(loadWorkspaceProfile());
    await runSync();
    setWorkspace(loadWorkspaceProfile());
    setWorkspaceOpen(false);
  };

  return (
    <div className="relative h-full w-full overflow-y-auto overflow-x-hidden bg-dark-950 font-sans text-dark-50">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-40 left-1/2 h-[460px] w-[820px] -translate-x-1/2 rounded-full bg-gold-400/[0.07] blur-[130px]" />
        <div className="absolute bottom-[-200px] right-[-120px] h-[380px] w-[380px] rounded-full bg-gold-500/[0.05] blur-[110px]" />
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,195,0,0.55) 1px, transparent 1px), linear-gradient(90deg, rgba(255,195,0,0.55) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage: 'radial-gradient(ellipse 80% 60% at 50% 30%, black, transparent 75%)',
            WebkitMaskImage: 'radial-gradient(ellipse 80% 60% at 50% 30%, black, transparent 75%)'
          }}
        />
      </div>

      <div className="relative mx-auto flex min-h-full w-full max-w-6xl flex-col px-4 py-5 sm:px-8 sm:py-7">
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <a
              href={homeHref}
              className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-gold-500 to-gold-400 text-dark-950 shadow-lg shadow-gold-500/20 transition-transform hover:scale-105"
              title="Retour à l’accueil Mockz"
              aria-label="Retour à l’accueil Mockz"
            >
              <Box className="h-4.5 w-4.5" />
            </a>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-lg font-black tracking-tight text-dark-50">
                  Mockz Espace
                </span>
                <span className="hidden rounded-full border border-dark-700/70 bg-dark-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-dark-300 sm:inline">
                  Mes projets
                </span>
              </div>
              <p className="text-[11px] text-dark-400">
                Tous vos espaces clients, enregistrés au même endroit
              </p>
            </div>
          </div>

          <div className="flex flex-shrink-0 items-center gap-2">
            <a
              href={`${homeHref}?app=print`}
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-dark-800 bg-dark-900/60 px-3 text-[11px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 md:flex"
            >
              Projets Print
            </a>
            <a
              href={homeHref}
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-dark-800 bg-dark-900/60 px-3 text-[11px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 sm:flex"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Accueil
            </a>
            <button
              type="button"
              onClick={() => setWorkspaceOpen(true)}
              className={`flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors sm:px-3 ${
                workspace
                  ? 'border-emerald-400/25 bg-emerald-400/[0.08] text-emerald-300 hover:border-emerald-400/45'
                  : 'border-dark-800 bg-dark-900/60 text-dark-300 hover:border-gold-400/40 hover:text-gold-400'
              }`}
              title="Espace de travail cloud"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span className="hidden max-w-[140px] truncate sm:inline">
                {workspace ? workspace.name : 'Espace de travail'}
              </span>
              <span
                className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${
                  workspace ? 'bg-emerald-400' : 'bg-dark-500'
                }`}
              />
            </button>
          </div>
        </header>

        <main className="mt-7 flex-1">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-gold-400">
                Sauvegardes locales &amp; cloud
              </span>
              <h1 className="mt-2 text-3xl font-black tracking-tight text-dark-50 sm:text-4xl">
                Mes projets
              </h1>
              <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-dark-300">
                Chaque projet s’enregistre automatiquement. Ouvrez-en un, travaillez, puis revenez
                ici pour passer à un autre client sans rien perdre.
              </p>
            </div>
            <div className="flex flex-shrink-0 items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                aria-label="Importer un fichier de sauvegarde Mockz Espace"
                onChange={(e) => handleImportFile(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={importBusy}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-dark-800 bg-dark-900/60 px-3 text-xs font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-50"
                title="Importer une sauvegarde .json"
              >
                {importBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">Importer</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm({ mode: 'create', name: 'Nouveau projet', clientName: '' })
                }
                className="flex h-10 items-center gap-1.5 rounded-xl bg-gold-400 px-3.5 text-xs font-black text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95"
              >
                <Plus className="h-4 w-4" strokeWidth={2.6} /> Nouveau projet
              </button>
            </div>
          </div>

          {/* Bandeau espace de travail */}
          <div className="mt-6 rounded-2xl border border-dark-700/60 bg-dark-900/60 px-3.5 py-3 sm:px-4">
            {workspace ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300">
                    <Cloud className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 truncate text-xs font-bold text-dark-100">
                      {workspace.name}
                      <span className="rounded-full border border-dark-700/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-dark-400">
                        {formatWorkspaceKey(workspace.key).slice(0, 9)}…
                      </span>
                    </p>
                    <p className="truncate text-[10px] text-dark-400">
                      {workspace.lastSyncAt
                        ? `Dernière synchro ${relativeTime(workspace.lastSyncAt)}`
                        : 'Espace cloud connecté'}
                      {workspace.email ? ` · ${workspace.email}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => runSync().catch(() => undefined)}
                    disabled={syncBusy}
                    className="flex h-8 items-center gap-1.5 rounded-lg bg-gold-400/15 px-2.5 text-[11px] font-bold text-gold-400 transition-colors hover:bg-gold-400/25 disabled:opacity-60"
                  >
                    {syncBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    {syncBusy ? syncLabel || 'Synchro…' : 'Synchroniser'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspaceOpen(true)}
                    className="flex h-8 items-center rounded-lg border border-dark-700/70 px-2.5 text-[11px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                  >
                    Gérer
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-dark-700/70 bg-dark-950/50 text-dark-300">
                    <HardDrive className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-dark-100">
                      Enregistrement local actif · aucun compte requis
                    </p>
                    <p className="text-[10px] leading-relaxed text-dark-400">
                      Pour sauvegarder en ligne et retrouver vos projets sur un autre appareil,
                      activez un espace de travail cloud gratuit.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWorkspaceOpen(true)}
                  className="flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-gold-400/35 bg-gold-400/10 px-2.5 text-[11px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
                >
                  <Cloud className="h-3.5 w-3.5" /> Sauvegarde cloud
                </button>
              </div>
            )}
          </div>

          {projects.length > 0 && (
            <div className="mt-6 flex items-center justify-between gap-3">
              <div className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-dark-500" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un projet, un client…"
                  aria-label="Rechercher un projet"
                  className="h-9 w-full rounded-xl border border-dark-800 bg-dark-900/60 pl-9 pr-3 text-xs text-dark-100 outline-none transition-colors placeholder:text-dark-500 focus:border-gold-400/45"
                />
              </div>
              <span className="flex-shrink-0 text-[10px] font-semibold text-dark-400">
                {filtered.length} projet{filtered.length > 1 ? 's' : ''}
                {search.trim() ? ` sur ${projects.length}` : ''}
              </span>
            </div>
          )}

          {projects.length === 0 ? (
            <div className="mt-8 flex flex-col items-center justify-center rounded-3xl border border-dashed border-dark-700/70 bg-dark-900/40 px-6 py-14 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-gold-400/25 bg-gold-400/10 text-gold-400">
                <FolderOpen className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-black text-dark-50">Aucun projet pour le moment</h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-dark-400">
                Créez votre premier espace 3D pour un client, ou importez une sauvegarde
                « Mockz Espace » au format JSON.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm({ mode: 'create', name: 'Nouveau projet', clientName: '' })
                  }
                  className="flex h-10 items-center gap-1.5 rounded-xl bg-gold-400 px-4 text-xs font-black text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.6} /> Créer un projet
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-10 items-center gap-1.5 rounded-xl border border-dark-700/70 px-3.5 text-xs font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                >
                  <Upload className="h-3.5 w-3.5" /> Importer un fichier
                </button>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-dark-800 bg-dark-900/50 px-5 py-9 text-center">
              <p className="text-sm font-bold text-dark-100">
                Aucun projet ne correspond à « {search.trim()} »
              </p>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="mt-2 text-[11px] font-semibold text-gold-400 hover:underline"
              >
                Effacer la recherche
              </button>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((summary) => {
                const draft = drafts.get(summary.id) || null;
                const meta = SHAPE_META[summary.shape] || SHAPE_META.rect;
                const ShapeIcon = meta.icon;
                const { dims, area } = projectDims(draft);
                const busy = actionId === summary.id;
                return (
                  <article
                    key={summary.id}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border border-dark-700/70 bg-dark-900/80 shadow-xl shadow-black/20 transition-all hover:-translate-y-0.5 hover:border-gold-400/45 hover:shadow-black/40"
                  >
                    <button
                      type="button"
                      onClick={() => openProject(summary.id)}
                      className="relative block aspect-[16/10] w-full overflow-hidden border-b border-dark-800/70 bg-gradient-to-br from-dark-850 to-dark-950 text-left"
                      aria-label={`Ouvrir le projet ${summary.name}`}
                    >
                      <ProjectPlanPreview project={draft} />
                      <span className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full border border-dark-700/70 bg-dark-950/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-dark-300 backdrop-blur-sm">
                        <ShapeIcon className="h-3 w-3 text-gold-400" /> {meta.label}
                      </span>
                      {draft?.share && (
                        <span className="absolute right-2.5 top-2.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-300 backdrop-blur-sm">
                          Partagé
                        </span>
                      )}
                      {summary.panels > 0 && (
                        <span className="absolute bottom-2.5 right-2.5 rounded-full border border-dark-700/70 bg-dark-950/80 px-2 py-0.5 text-[10px] font-semibold text-dark-300 backdrop-blur-sm">
                          {summary.panels} panneau{summary.panels > 1 ? 'x' : ''}
                        </span>
                      )}
                    </button>

                    <div className="flex flex-1 flex-col p-3.5">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-black tracking-tight text-dark-50">
                          {summary.name}
                        </h3>
                        <p className="mt-0.5 truncate text-[11px] text-dark-400">
                          {summary.clientName || 'Client non renseigné'}
                        </p>
                      </div>
                      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold text-dark-300">
                        <span>{fmt(area, 1)} m²</span>
                        <span className="text-dark-600">·</span>
                        <span>{dims}</span>
                        {summary.elements > 0 && (
                          <>
                            <span className="text-dark-600">·</span>
                            <span>{summary.elements} élément{summary.elements > 1 ? 's' : ''}</span>
                          </>
                        )}
                      </p>
                      <p
                        className="mt-1 text-[10px] text-dark-500"
                        title={summary.updatedAt ? formatDateTime(summary.updatedAt) : ''}
                      >
                        Modifié {relativeTime(summary.updatedAt)}
                      </p>

                      <div className="mt-3 flex items-center gap-1.5 border-t border-dark-800/70 pt-3">
                        <button
                          type="button"
                          onClick={() => openProject(summary.id)}
                          className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-dark-800 text-[11px] font-bold text-dark-100 transition-colors hover:bg-gold-400 hover:text-dark-950"
                        >
                          <FolderOpen className="h-3.5 w-3.5" /> Ouvrir
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              mode: 'edit',
                              id: summary.id,
                              name: summary.name,
                              clientName: summary.clientName || ''
                            })
                          }
                          title="Renommer / modifier le client"
                          aria-label={`Modifier ${summary.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-dark-700/70 text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(summary.id)}
                          disabled={busy}
                          title="Dupliquer le projet"
                          aria-label={`Dupliquer ${summary.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-dark-700/70 text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-40"
                        >
                          {busy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExport(summary.id)}
                          disabled={busy}
                          title="Exporter la sauvegarde (.json avec visuels)"
                          aria-label={`Exporter ${summary.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-dark-700/70 text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-40"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(summary)}
                          title="Supprimer le projet"
                          aria-label={`Supprimer ${summary.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-dark-700/70 text-dark-400 transition-colors hover:border-red-400/40 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <p className="mt-8 flex items-start gap-2 rounded-2xl border border-dark-800/70 bg-dark-900/40 px-3.5 py-3 text-[10px] leading-relaxed text-dark-400">
            <FileJson className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-dark-500" />
            <span>
              Astuce sauvegarde : « Exporter » crée un fichier <span className="font-mono">.json</span>{' '}
              contenant le projet et ses visuels. Rangez-le par client ou importez-le sur un autre
              appareil, même sans espace cloud.
            </span>
          </p>
        </main>
      </div>

      {/* Modale création / édition */}
      {form && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={form.mode === 'create' ? 'Nouveau projet' : 'Modifier le projet'}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setForm(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-dark-700/80 bg-dark-900 shadow-2xl shadow-black/60">
            <div className="flex items-center justify-between gap-3 border-b border-dark-800/80 px-5 py-4">
              <h2 className="text-base font-black tracking-tight text-dark-50">
                {form.mode === 'create' ? 'Nouveau projet' : 'Modifier le projet'}
              </h2>
              <button
                type="button"
                onClick={() => setForm(null)}
                aria-label="Fermer"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-dark-800 bg-dark-950/50 text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              className="space-y-3 px-5 py-4"
              onSubmit={(e) => {
                e.preventDefault();
                const name = form.name.trim() || 'Nouveau projet';
                if (form.mode === 'create') handleCreateSubmit(name, form.clientName);
                else if (form.id) handleEditSubmit(form.id, name, form.clientName);
              }}
            >
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">
                  Nom du projet
                </span>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex. Stand Salon · Foire annuelle"
                  maxLength={80}
                  autoFocus
                  aria-label="Nom du projet"
                  className="mt-1.5 w-full rounded-xl border border-dark-700/70 bg-dark-950/60 px-3 py-2.5 text-sm text-dark-50 outline-none transition-colors placeholder:text-dark-500 focus:border-gold-400/50"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">
                  Client (optionnel)
                </span>
                <input
                  type="text"
                  value={form.clientName}
                  onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                  placeholder="Ex. Nom du client"
                  maxLength={80}
                  aria-label="Nom du client"
                  className="mt-1.5 w-full rounded-xl border border-dark-700/70 bg-dark-950/60 px-3 py-2.5 text-sm text-dark-50 outline-none transition-colors placeholder:text-dark-500 focus:border-gold-400/50"
                />
              </label>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setForm(null)}
                  className="h-9 rounded-xl border border-dark-700/70 px-3.5 text-xs font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex h-9 items-center gap-1.5 rounded-xl bg-gold-400 px-4 text-xs font-black text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95"
                >
                  {form.mode === 'create' ? (
                    <>
                      <Plus className="h-3.5 w-3.5" strokeWidth={2.6} /> Créer et ouvrir
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" strokeWidth={3} /> Enregistrer
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation suppression */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmer la suppression"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-dark-700/80 bg-dark-900 shadow-2xl shadow-black/60">
            <div className="px-5 py-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl border border-red-400/30 bg-red-500/10 text-red-300">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-black tracking-tight text-dark-50">
                    Supprimer « {deleteTarget.name} » ?
                  </h2>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-dark-400">
                    Le projet sera retiré de cet appareil
                    {workspace ? ' et de votre espace cloud' : ''}. Les liens clients déjà publiés
                    et les visuels stockés en ligne ne sont pas supprimés.
                  </p>
                </div>
              </div>
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="h-9 rounded-xl border border-dark-700/70 px-3.5 text-xs font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  className="flex h-9 items-center gap-1.5 rounded-xl bg-red-500 px-4 text-xs font-black text-white shadow-lg shadow-red-500/20 transition-all hover:bg-red-400 active:scale-95"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Supprimer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <WorkspaceModal
        open={workspaceOpen}
        onClose={() => setWorkspaceOpen(false)}
        onConnected={handleConnected}
        onProfileChange={(profile) => setWorkspace(profile)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed left-1/2 top-5 z-[60] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-2 text-[11px] font-semibold shadow-2xl backdrop-blur-xl ${
            toastError
              ? 'border-red-400/30 bg-dark-850/95 text-red-200'
              : 'border-gold-400/25 bg-dark-850/95 text-dark-100'
          }`}
        >
          {!toastError && (
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-gold-400 text-dark-950">
              <Check className="h-2.5 w-2.5" strokeWidth={3} />
            </span>
          )}
          {toast}
        </div>
      )}
    </div>
  );
};

export default ProjectsDashboard;

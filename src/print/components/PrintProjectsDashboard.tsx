import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  Cloud,
  Copy,
  Download,
  FileCheck,
  FileJson,
  FolderOpen,
  HardDrive,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { FORMAT_DIMENSIONS, PageFormat } from '../../types';
import {
  createPrintProject,
  deletePrintProject,
  duplicatePrintProject,
  listPrintProjects,
  renamePrintProject,
  PrintProjectSummary
} from '../state/printProjects';
import { buildPrintBundle, downloadPrintBundle, importPrintBundle } from '../state/printFiles';
import {
  clearDeletedProject,
  formatWorkspaceKey,
  loadWorkspaceProfile,
  markProjectDeleted,
  removeProjectFromCloud,
  syncAllWorkspace,
  WorkspaceProfile
} from '../../space/cloud/workspace';
import { WorkspaceModal } from '../../space/components/WorkspaceModal';
import { formatDateTime } from '../../space/utils/format';

const FORMAT_SHORT: Record<PageFormat, string> = {
  a5: 'A5',
  a4: 'A4',
  square: 'Carré',
  landscape: 'Paysage'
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

export const PrintCoverPreview: React.FC<{ summary: PrintProjectSummary }> = ({ summary }) => {
  const dims = FORMAT_DIMENSIONS[summary.format] || FORMAT_DIMENSIONS.a5;
  return (
    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-dark-850 to-dark-950">
      <div
        className="relative shadow-2xl shadow-black/50"
        style={{
          aspectRatio: `${dims.width} / ${dims.height}`,
          height: '72%',
          borderRadius: '2px 5px 5px 2px',
          background: 'linear-gradient(135deg, #2a231a 0%, #403526 55%, #1b1712 100%)',
          border: '1px solid rgba(255,195,0,0.28)'
        }}
      >
        <span
          className="absolute left-0 top-0 h-full w-[6%] rounded-l"
          style={{
            background: 'rgba(0,0,0,0.32)',
            borderRight: '1px solid rgba(255,255,255,0.06)'
          }}
        />
        <div className="flex h-full flex-col items-center justify-center px-1.5 text-center">
          <BookOpen className="h-4 w-4 text-gold-400/80" />
          <span className="mt-1 line-clamp-2 text-[10px] font-bold uppercase tracking-wider text-dark-200">
            {summary.name}
          </span>
          <span className="mt-0.5 text-[10px] font-semibold text-dark-400">
            {FORMAT_SHORT[summary.format] || 'A5'} · {summary.pageCount} p.
          </span>
        </div>
      </div>
    </div>
  );
};

interface FormState {
  mode: 'create' | 'edit';
  id?: string;
  name: string;
  clientName: string;
}

export const PrintProjectsDashboard: React.FC = () => {
  const [projects, setProjects] = useState<PrintProjectSummary[]>(() => listPrintProjects());
  const [workspace, setWorkspace] = useState<WorkspaceProfile | null>(() => loadWorkspaceProfile());
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PrintProjectSummary | null>(null);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [toastError, setToastError] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncLabel, setSyncLabel] = useState('');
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
    setProjects(listPrintProjects());
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.clientName || '').toLowerCase().includes(q) ||
        p.format.toLowerCase().includes(q)
    );
  }, [projects, search]);

  const openProject = useCallback((id: string) => {
    window.location.href = `${window.location.pathname}?app=print&p=${encodeURIComponent(id)}`;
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

  const handleDuplicate = async (id: string) => {
    setActionId(id);
    try {
      const newId = duplicatePrintProject(id);
      refresh();
      if (newId) showToast('Copie créée');
      if (loadWorkspaceProfile()) runSync().catch(() => undefined);
    } finally {
      setActionId(null);
    }
  };

  const handleExport = (id: string) => {
    setActionId(id);
    try {
      const bundle = buildPrintBundle(id);
      downloadPrintBundle(bundle);
      showToast('Sauvegarde Print exportée (visuels inclus)');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export impossible', true);
    } finally {
      setActionId(null);
    }
  };

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importPrintBundle(text);
      refresh();
      showToast(`« ${imported.name} » importé`);
      if (loadWorkspaceProfile()) runSync().catch(() => undefined);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import impossible', true);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    const name = deleteTarget.name;
    deletePrintProject(id);
    setDeleteTarget(null);
    refresh();
    if (loadWorkspaceProfile()) {
      markProjectDeleted(id);
      try {
        await removeProjectFromCloud(id);
        clearDeletedProject(id);
      } catch {
        /* propagé à la prochaine synchro */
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

  const handleFormSubmit = (name: string, clientName: string) => {
    if (!form) return;
    if (form.mode === 'create') {
      const meta = createPrintProject(name || 'Nouveau projet', clientName);
      setForm(null);
      openProject(meta.id);
      return;
    }
    if (form.id) {
      renamePrintProject(form.id, name, clientName);
      refresh();
      showToast('Projet Print mis à jour');
      if (loadWorkspaceProfile()) runSync().catch(() => undefined);
    }
    setForm(null);
  };

  return (
    <div className="relative h-full w-full overflow-y-auto overflow-x-hidden bg-dark-950 font-sans text-dark-50">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-40 left-1/2 h-[460px] w-[820px] -translate-x-1/2 rounded-full bg-gold-400/[0.07] blur-[130px]" />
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
              <BookOpen className="h-4.5 w-4.5" />
            </a>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-lg font-black tracking-tight text-dark-50">
                  Mockz Print
                </span>
                <span className="hidden rounded-full border border-dark-700/70 bg-dark-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-dark-300 sm:inline">
                  Mes projets
                </span>
              </div>
              <p className="text-[11px] text-dark-400">
                Livrets, brochures et faire-part : chaque client au même endroit
              </p>
            </div>
          </div>
          <div className="flex flex-shrink-0 items-center gap-2">
            <a
              href={`${homeHref}?app=space`}
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-dark-800 bg-dark-900/60 px-3 text-[11px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 md:flex"
            >
              Projets Espace 3D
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
              <span className="hidden max-w-[120px] truncate sm:inline">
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
                Mes projets Print
              </h1>
              <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-dark-300">
                Retrouvez toutes vos maquettes de livrets et faire-part. Chaque projet s’enregistre
                automatiquement ; ouvrez-en un, travaillez, puis revenez ici pour un autre client.
              </p>
            </div>
            <div className="flex flex-shrink-0 items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                aria-label="Importer une sauvegarde Mockz Print"
                onChange={(e) => handleImportFile(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-dark-800 bg-dark-900/60 px-3 text-xs font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                title="Importer une sauvegarde .json"
              >
                <Upload className="h-3.5 w-3.5" />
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
                      Espace partagé Espace 3D + Print
                      {workspace.lastSyncAt
                        ? ` · dernière synchro ${relativeTime(workspace.lastSyncAt)}`
                        : ''}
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
                      Enregistrement local actif, aucun compte requis
                    </p>
                    <p className="text-[10px] leading-relaxed text-dark-400">
                      Activez un espace de travail cloud gratuit pour retrouver vos projets Espace
                      et Print sur un autre appareil.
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
                  aria-label="Rechercher un projet Print"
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
                <BookOpen className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-black text-dark-50">
                Aucun projet Print pour le moment
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-dark-400">
                Créez un livret, une brochure ou un faire-part pour un client, ou importez une
                sauvegarde « Mockz Print » au format JSON.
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
                const busy = actionId === summary.id;
                const dims = FORMAT_DIMENSIONS[summary.format] || FORMAT_DIMENSIONS.a5;
                return (
                  <article
                    key={summary.id}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border border-dark-700/70 bg-dark-900/80 shadow-xl shadow-black/20 transition-all hover:-translate-y-0.5 hover:border-gold-400/45 hover:shadow-black/40"
                  >
                    <button
                      type="button"
                      onClick={() => openProject(summary.id)}
                      className="relative block aspect-[16/10] w-full overflow-hidden border-b border-dark-800/70 text-left"
                      aria-label={`Ouvrir le projet ${summary.name}`}
                    >
                      <PrintCoverPreview summary={summary} />
                      <span className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full border border-dark-700/70 bg-dark-950/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-dark-300 backdrop-blur-sm">
                        <BookOpen className="h-3 w-3 text-gold-400" /> {FORMAT_SHORT[summary.format] || 'A5'}
                      </span>
                      {summary.batApproved && (
                        <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-300 backdrop-blur-sm">
                          <FileCheck className="h-3 w-3" /> BAT
                        </span>
                      )}
                      <span className="absolute bottom-2.5 right-2.5 rounded-full border border-dark-700/70 bg-dark-950/80 px-2 py-0.5 text-[10px] font-semibold text-dark-300 backdrop-blur-sm">
                        {summary.pageCount} page{summary.pageCount > 1 ? 's' : ''} · {dims.ratio}
                      </span>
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
                        <span>{dims.label.split(' (')[0]}</span>
                        {summary.commentsCount > 0 && (
                          <>
                            <span className="text-dark-600">·</span>
                            <span className="flex items-center gap-1">
                              <MessageSquare className="h-3 w-3" /> {summary.commentsCount} retour
                              {summary.commentsCount > 1 ? 's' : ''}
                            </span>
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
              avec les pages et leurs visuels. Rangez-le par client ou importez-le sur un autre
              appareil, même sans espace cloud.
            </span>
          </p>
        </main>
      </div>

      {form && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={form.mode === 'create' ? 'Nouveau projet Print' : 'Modifier le projet Print'}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setForm(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-dark-700/80 bg-dark-900 shadow-2xl shadow-black/60">
            <div className="flex items-center justify-between gap-3 border-b border-dark-800/80 px-5 py-4">
              <h2 className="text-base font-black tracking-tight text-dark-50">
                {form.mode === 'create' ? 'Nouveau projet Print' : 'Modifier le projet Print'}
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
                handleFormSubmit(form.name.trim() || 'Nouveau projet', form.clientName);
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
                  placeholder="Ex. Livret anniversaire Orange"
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
                  placeholder="Ex. Orange Togo"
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
                    ne sont pas supprimés.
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

export default PrintProjectsDashboard;

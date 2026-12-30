import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Crown,
  Link2,
  BookOpen,
  Check,
  Cloud,
  Copy,
  Download,
  FileJson,
  FolderOpen,
  LayoutGrid,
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
import '../styles/space-shell.css';
import { ThemeToggle } from './ThemeToggle';
import { LanguageToggle } from './LanguageToggle';
import { UsageStatsModal } from './UsageStatsModal';
import { PlanModal } from './PlanModal';
import { ClientLinksModal } from './ClientLinksModal';
import { FeedbackCenterModal } from './FeedbackCenterModal';
import { BILLING_ENABLED, canCreateProject, FREE_LIMITS, effectiveEntitlements } from '../utils/plan';
import { isReconnect, offlineMessage, useOnlineStatus } from '../utils/offline';
import { SpaceProject } from '../space/types';
import { resolveVenue } from '../space/geometry/room';
import {
  createSpaceProject,
  deleteSpaceProject,
  duplicateSpaceProject,
  listSpaceProjects,
  loadDraft,
  renameSpaceProject,
  SpaceProjectSummary,
  updateSpaceProjectClient
} from '../space/state/projectStore';
import {
  buildProjectBundle,
  downloadProjectBundle,
  importProjectBundle
} from '../space/state/projectFiles';
import {
  buildPrintBundle,
  downloadPrintBundle,
  importPrintBundle
} from '../print/state/printFiles';
import {
  createPrintProject,
  deletePrintProject,
  duplicatePrintProject,
  listPrintProjects,
  renamePrintProject,
  PrintProjectSummary
} from '../print/state/printProjects';
import {
  clearDeletedProject,
  formatWorkspaceKey,
  loadWorkspaceProfile,
  markProjectDeleted,
  removeProjectFromCloud,
  syncAllWorkspace,
  WorkspaceProfile
} from '../space/cloud/workspace';
import { loadShare } from '../space/cloud/share';
import { WorkspaceModal } from '../space/components/WorkspaceModal';
import { ConfirmDialog } from '../space/components/ConfirmDialog';
import { ProjectPlanPreview } from '../space/components/ProjectsDashboard';
import { PrintCoverPreview } from '../print/components/PrintProjectsDashboard';
import { ProjectThumbnail } from './ProjectThumbnail';
import { deleteThumbnail, thumbKey } from '../thumbnails/service';

type Kind = 'space' | 'print';
type Filter = 'all' | Kind;
type Status = 'draft' | 'shared' | 'commented' | 'bat';

interface SpaceRow {
  summary: SpaceProjectSummary;
  draft: SpaceProject | null;
}

interface UnifiedRow {
  key: string;
  kind: Kind;
  id: string;
  name: string;
  clientName?: string;
  updatedAt: string;
  status: Status;
  meta: string;
  shareId?: string;
  spaceDraft?: SpaceProject | null;
  printSummary?: PrintProjectSummary;
}

interface FormState {
  mode: 'create' | 'edit';
  kind: Kind;
  id?: string;
  name: string;
  clientName: string;
}

interface ToastState {
  msg: string;
  error?: boolean;
}

const SHAPE_LABEL: Record<string, string> = {
  rect: 'Rectangle',
  square: 'Carré',
  circle: 'Cercle',
  polygon: 'Polygone'
};

const FORMAT_SHORT: Record<string, string> = {
  a5: 'A5',
  a4: 'A4',
  square: 'Carré',
  landscape: 'Paysage'
};

const STATUS_LABEL: Record<Status, string> = {
  draft: 'Brouillon',
  shared: 'Partagé',
  commented: 'Commenté',
  bat: 'BAT validé'
};

function fmt(value: number, decimals = 2): string {
  return value.toLocaleString('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
    useGrouping: false
  });
}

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

function readSpaceRows(): SpaceRow[] {
  return listSpaceProjects().map((summary) => {
    let draft: SpaceProject | null = null;
    try {
      draft = loadDraft(summary.id);
    } catch {
      draft = null;
    }
    return { summary, draft };
  });
}

function spaceMeta(row: SpaceRow): string {
  const { summary, draft } = row;
  const shape = SHAPE_LABEL[summary.shape] || 'Espace';
  let dims = '';
  let area = summary.area;
  if (draft) {
    try {
      const rv = resolveVenue(draft.venue);
      area = rv.area;
      dims =
        rv.shape === 'circle'
          ? `Ø ${fmt(rv.radius * 2, 1)} m`
          : `${fmt(rv.width, 1)} × ${fmt(rv.depth, 1)} m`;
    } catch {
      dims = '';
    }
  }
  const parts = [shape, `${fmt(area, 1)} m²`];
  if (dims) parts.push(dims);
  if (summary.panels > 0) parts.push(`${summary.panels} panneau${summary.panels > 1 ? 'x' : ''}`);
  if (summary.elements > 0) parts.push(`${summary.elements} élément${summary.elements > 1 ? 's' : ''}`);
  return parts.join(' · ');
}

function printMeta(summary: PrintProjectSummary): string {
  const pages = `${summary.pageCount} page${summary.pageCount > 1 ? 's' : ''}`;
  return `${FORMAT_SHORT[summary.format] || 'A5'} · ${pages}`;
}

function StatusIcon({ status }: { status: Status }) {
  if (status === 'bat') return <Check aria-hidden="true" />;
  if (status === 'commented') return <MessageSquare aria-hidden="true" />;
  if (status === 'shared') return <Cloud aria-hidden="true" />;
  return <FileJson aria-hidden="true" />;
}

interface UnifiedDashboardProps {
  initialFilter?: Filter;
}

/**
 * Tableau de bord unique Mockz : projets Espace et Print au même endroit,
 * filtre, recherche, statuts réels, sauvegarde cloud expliquée simplement.
 */
export const UnifiedDashboard: React.FC<UnifiedDashboardProps> = ({ initialFilter = 'all' }) => {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [search, setSearch] = useState('');
  const [spaceRows, setSpaceRows] = useState<SpaceRow[]>(() => readSpaceRows());
  const [printRows, setPrintRows] = useState<PrintProjectSummary[]>(() => listPrintProjects());
  const [remoteStatus, setRemoteStatus] = useState<
    Record<string, { comments: number; bat: boolean }>
  >({});
  const [workspace, setWorkspace] = useState<WorkspaceProfile | null>(() => loadWorkspaceProfile());
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [metricsOpen, setMetricsOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncLabel, setSyncLabel] = useState('');
  const [form, setForm] = useState<FormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedRow | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastTimer = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const baseHref = typeof window !== 'undefined' ? window.location.pathname : '/';

  const showToast = useCallback((msg: string, error = false) => {
    setToast({ msg, error });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const refresh = useCallback(() => {
    setSpaceRows(readSpaceRows());
    setPrintRows(listPrintProjects());
    setWorkspace(loadWorkspaceProfile());
  }, []);

  // Le retour et le BAT vivent dans spaceShares/<shareId> : lecture seule au tableau de bord.
  const shareKey = useMemo(
    () =>
      spaceRows
        .map((row) => row.draft?.share?.shareId)
        .filter((id): id is string => Boolean(id))
        .sort()
        .join(','),
    [spaceRows]
  );

  useEffect(() => {
    if (!shareKey) return;
    let cancelled = false;
    const ids = shareKey.split(',');
    (async () => {
      const next: Record<string, { comments: number; bat: boolean }> = {};
      await Promise.all(
        ids.map(async (id) => {
          try {
            const share = await loadShare(id);
            if (share) {
              next[id] = {
                comments: share.comments.length,
                bat: Boolean(share.batApproval)
              };
            }
          } catch {
            /* hors ligne : le statut local reste affiché */
          }
        })
      );
      if (!cancelled) setRemoteStatus((prev) => ({ ...prev, ...next }));
    })();
    return () => {
      cancelled = true;
    };
  }, [shareKey]);

  const rows = useMemo<UnifiedRow[]>(() => {
    const spaces: UnifiedRow[] = spaceRows.map((row) => {
      const shareId = row.draft?.share?.shareId;
      const remote = shareId ? remoteStatus[shareId] : undefined;
      const status: Status = remote?.bat
        ? 'bat'
        : remote && remote.comments > 0
          ? 'commented'
          : shareId
            ? 'shared'
            : 'draft';
      return {
        key: `space:${row.summary.id}`,
        kind: 'space',
        id: row.summary.id,
        name: row.summary.name,
        clientName: row.summary.clientName,
        updatedAt: row.summary.updatedAt,
        status,
        meta: spaceMeta(row),
        shareId,
        spaceDraft: row.draft
      };
    });
    const prints: UnifiedRow[] = printRows.map((summary) => {
      const status: Status = summary.batApproved
        ? 'bat'
        : summary.commentsCount > 0
          ? 'commented'
          : 'draft';
      return {
        key: `print:${summary.id}`,
        kind: 'print',
        id: summary.id,
        name: summary.name,
        clientName: summary.clientName,
        updatedAt: summary.updatedAt,
        status,
        meta: printMeta(summary),
        printSummary: summary
      };
    });
    return [...spaces, ...prints].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }, [spaceRows, printRows, remoteStatus]);

  const counts = useMemo(
    () => ({
      all: rows.length,
      space: rows.filter((row) => row.kind === 'space').length,
      print: rows.filter((row) => row.kind === 'print').length
    }),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== 'all' && row.kind !== filter) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        (row.clientName || '').toLowerCase().includes(q) ||
        row.meta.toLowerCase().includes(q)
      );
    });
  }, [rows, filter, search]);

  const openRow = useCallback(
    (row: UnifiedRow) => {
      window.location.href =
        row.kind === 'space'
          ? `${baseHref}?app=space&p=${encodeURIComponent(row.id)}`
          : `${baseHref}?app=print&p=${encodeURIComponent(row.id)}`;
    },
    [baseHref]
  );

  const runSync = useCallback(
    async (manual = false) => {
      if (!loadWorkspaceProfile()) return;
      setSyncBusy(true);
      setSyncLabel('Synchronisation…');
      try {
        const res = await syncAllWorkspace((label) => setSyncLabel(label));
        refresh();
        const parts: string[] = [];
        if (res.pulled > 0) parts.push(`${res.pulled} récupéré${res.pulled > 1 ? 's' : ''}`);
        if (res.pushed > 0) parts.push(`${res.pushed} envoyé${res.pushed > 1 ? 's' : ''}`);
        if (manual) {
          showToast(parts.length > 0 ? `Synchronisé · ${parts.join(', ')}` : 'Espace déjà à jour');
        }
      } catch (err) {
        if (manual) {
          const raw = err instanceof Error ? err.message : '';
          showToast(
            /failed to fetch|networkerror|load failed/i.test(raw)
              ? 'Synchronisation impossible : vérifiez votre connexion.'
              : raw || 'Synchronisation impossible.',
            true
          );
        }
      } finally {
        setSyncBusy(false);
        setSyncLabel('');
      }
    },
    [refresh, showToast]
  );

  // PWA hors-ligne : au retour de la connexion, relance la synchronisation.
  const online = useOnlineStatus();
  const wasOnlineRef = useRef(online);
  useEffect(() => {
    if (isReconnect(wasOnlineRef.current, online) && workspace) {
      void runSync(false);
    }
    wasOnlineRef.current = online;
  }, [online, workspace, runSync]);

  // Fermer le formulaire avec Échap
  useEffect(() => {
    if (!form) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setForm(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [form]);

  const openCreate = () => {
    if (!canCreateProject(rows.length, effectiveEntitlements())) {
      showToast(
        `Offre gratuite : ${FREE_LIMITS.maxProjects} projets maximum — débloquez Mockz Pro pour en créer plus.`,
        true
      );
      setPlanOpen(true);
      return;
    }
    setForm({
      mode: 'create',
      kind: filter === 'print' ? 'print' : 'space',
      name: '',
      clientName: ''
    });
  };

  const openEdit = (row: UnifiedRow) => {
    setForm({
      mode: 'edit',
      kind: row.kind,
      id: row.id,
      name: row.name,
      clientName: row.clientName || ''
    });
  };

  const submitForm = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!form) return;
    const name = form.name.trim();
    if (!name) {
      showToast('Donnez un nom au projet.', true);
      return;
    }
    const client = form.clientName.trim();

    if (form.mode === 'create') {
      if (!canCreateProject(rows.length, effectiveEntitlements())) {
        showToast(
          `Limite gratuite atteinte (${FREE_LIMITS.maxProjects} projets) — débloquez Mockz Pro pour continuer.`,
          true
        );
        setPlanOpen(true);
        setForm(null);
        return;
      }
      if (form.kind === 'space') {
        const project = createSpaceProject(name, client);
        window.location.href = `${baseHref}?app=space&p=${encodeURIComponent(project.id)}`;
      } else {
        const project = createPrintProject(name, client);
        window.location.href = `${baseHref}?app=print&p=${encodeURIComponent(project.id)}`;
      }
      return;
    }

    if (!form.id) return;
    if (form.kind === 'space') {
      renameSpaceProject(form.id, name);
      updateSpaceProjectClient(form.id, client);
    } else {
      renamePrintProject(form.id, name, client);
    }
    setForm(null);
    refresh();
    void runSync(false);
    showToast('Projet mis à jour');
  };

  const handleDuplicate = (row: UnifiedRow) => {
    const id = row.kind === 'space' ? duplicateSpaceProject(row.id) : duplicatePrintProject(row.id);
    refresh();
    if (id) {
      void runSync(false);
      showToast('Copie créée');
    } else {
      showToast('Impossible de dupliquer ce projet.', true);
    }
  };

  const handleExport = async (row: UnifiedRow) => {
    try {
      if (row.kind === 'space') {
        const draft = loadDraft(row.id);
        if (!draft) throw new Error('Projet introuvable sur cet appareil.');
        const bundle = await buildProjectBundle(draft);
        downloadProjectBundle(bundle);
      } else {
        downloadPrintBundle(buildPrintBundle(row.id));
      }
      showToast('Sauvegarde .json exportée');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export impossible.', true);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        throw new Error('Fichier illisible : ce n’est pas un JSON valide.');
      }
      if (parsed.format === 'mockz-space-bundle') {
        await importProjectBundle(raw);
      } else if (parsed.format === 'mockz-print-bundle') {
        importPrintBundle(raw);
      } else {
        throw new Error('Ce fichier n’est pas une sauvegarde Mockz.');
      }
      refresh();
      void runSync(false);
      showToast('Projet importé sur cet appareil');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import impossible.', true);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    if (target.kind === 'space') deleteSpaceProject(target.id);
    else deletePrintProject(target.id);
    void deleteThumbnail(thumbKey(target.kind, target.id));
    refresh();
    if (loadWorkspaceProfile()) {
      markProjectDeleted(target.id);
      try {
        await removeProjectFromCloud(target.id);
        clearDeletedProject(target.id);
      } catch {
        /* la suppression sera propagée à la prochaine synchro */
      }
      setWorkspace(loadWorkspaceProfile());
    }
    showToast(`« ${target.name} » supprimé de cet appareil`);
  };

  const handleConnected = async (_profile: WorkspaceProfile) => {
    setWorkspace(loadWorkspaceProfile());
    await runSync(false);
    setWorkspaceOpen(false);
    showToast('Espace cloud connecté');
  };

  return (
    <div className="ud-page">
      {toast && (
        <div role="status" aria-live="polite" className={`mz-toast${toast.error ? ' is-error' : ''}`}>
          <span className="mz-toast-dot" aria-hidden="true">
            {toast.error ? <AlertTriangle strokeWidth={2.6} /> : <Check strokeWidth={3} />}
          </span>
          {toast.msg}
        </div>
      )}

      <header className="ud-top">
        <a
          href={baseHref}
          className="mz-logo"
          title="Mockz, mes projets"
          aria-label="Mockz, mes projets"
          style={{ textDecoration: 'none' }}
        >
          <span aria-hidden="true">M</span>
        </a>
        <div className="mz-brand">
          <span className="mz-wordmark">Mockz</span>
          <span className="mz-product">Mes projets</span>
        </div>
        <span className="ud-top-spacer" />
        <button
          type="button"
          onClick={() => setMetricsOpen(true)}
          className="mz-icon-btn"
          title="Statistiques d’usage"
          aria-label="Statistiques d’usage"
        >
          <BarChart3 aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setLinksOpen(true)}
          className="mz-icon-btn"
          title="Liens clients"
          aria-label="Liens clients"
        >
          <Link2 aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setFeedbackOpen(true)}
          className="mz-icon-btn"
          title="Retours clients"
          aria-label="Retours clients"
        >
          <MessageSquare aria-hidden="true" />
        </button>
        {BILLING_ENABLED && (
          <button
            type="button"
            onClick={() => setPlanOpen(true)}
            className="mz-icon-btn"
            title="Offre et packs"
            aria-label="Offre et packs"
          >
            <Crown aria-hidden="true" />
          </button>
        )}
        <LanguageToggle className="mz-icon-btn" />
        <ThemeToggle className="mz-icon-btn" />
      </header>

      <div className="ud-wrap">
        {!online && (
          <div className="ud-cloudbar" role="status" aria-live="polite">
            <span className="ud-cloudbar-text">
              <span className="ud-cloud-dot is-off" aria-hidden="true" />
              <span>{offlineMessage(online, !!workspace)}</span>
            </span>
          </div>
        )}
        <section className="ud-hero">
          <div className="ud-hero-copy">
            <span className="mz-eyebrow">Vos projets</span>
            <h1>Mes projets</h1>
            <p>
              Un seul endroit pour vos espaces et vos imprimés. Ouvrez un projet, travaillez, revenez
              à un autre client : tout est enregistré automatiquement.
            </p>
          </div>
          <button type="button" className="mz-primary ud-new-btn" onClick={openCreate}>
            <Plus aria-hidden="true" />
            Nouveau projet
          </button>
        </section>

        {workspace ? (
          <div className="ud-cloudbar">
            <span className="ud-cloudbar-text">
              <span className="ud-cloud-dot" aria-hidden="true" />
              <span>
                <strong>Espace cloud connecté</strong> ·{' '}
                <code>{formatWorkspaceKey(workspace.key)}</code>
                {syncBusy ? ` · ${syncLabel || 'Synchronisation…'}` : ' · vos projets suivent vos appareils'}
              </span>
            </span>
            <div className="ud-cloudbar-actions">
              <button
                type="button"
                className="mz-ghost-pill"
                onClick={() => {
                  void runSync(true);
                }}
                disabled={syncBusy}
              >
                {syncBusy ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw aria-hidden="true" />
                )}
                Synchroniser
              </button>
              <button
                type="button"
                className="mz-ghost-pill"
                onClick={() => setWorkspaceOpen(true)}
              >
                Gérer
              </button>
            </div>
          </div>
        ) : (
          <div className="ud-cloudbar">
            <span className="ud-cloudbar-text">
              <span className="ud-cloud-dot is-off" aria-hidden="true" />
              <span>
                Vos projets sont enregistrés sur cet appareil. Une clé de sauvegarde, sans compte ni
                mot de passe, permet de les retrouver sur un autre appareil.
              </span>
            </span>
            <div className="ud-cloudbar-actions">
              <button
                type="button"
                className="mz-ghost-pill"
                onClick={() => setWorkspaceOpen(true)}
              >
                <Cloud aria-hidden="true" />
                Activer la sauvegarde cloud
              </button>
            </div>
          </div>
        )}

        {rows.length > 0 && (
        <div className="ud-toolbar">
          <div className="ud-filters" role="group" aria-label="Filtrer les projets">
            {(
              [
                ['all', 'Tous'],
                ['space', 'Espace'],
                ['print', 'Print']
              ] as Array<[Filter, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className="ud-filter"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
              >
                {label}
                <span className="ud-count">{counts[id]}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="mz-ghost-pill ud-import-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Importer une sauvegarde .json"
          >
            <Upload aria-hidden="true" />
            Importer
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="sr"
            onChange={(e) => {
              void handleImportFile(e);
            }}
          />

          <div className="ud-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un projet ou un client"
              aria-label="Rechercher un projet ou un client"
            />
          </div>
        </div>
        )}

        {filtered.length > 0 ? (
          <div className="ud-grid">
            {filtered.map((row) => (
              <article key={row.key} className="ud-card">
                <button
                  type="button"
                  className="ud-preview"
                  onClick={() => openRow(row)}
                  aria-label={`Ouvrir ${row.name}`}
                >
                  {row.kind === 'space' ? (
                    <ProjectThumbnail
                      kind="space"
                      id={row.id}
                      stamp={row.updatedAt}
                      project={row.spaceDraft ?? null}
                      fallback={<ProjectPlanPreview project={row.spaceDraft ?? null} />}
                    />
                  ) : (
                    <ProjectThumbnail
                      kind="print"
                      id={row.id}
                      stamp={row.updatedAt}
                      fallback={
                        <PrintCoverPreview summary={row.printSummary as PrintProjectSummary} />
                      }
                    />
                  )}
                  <span className="ud-kind">
                    {row.kind === 'space' ? (
                      <LayoutGrid aria-hidden="true" />
                    ) : (
                      <BookOpen aria-hidden="true" />
                    )}
                    {row.kind === 'space' ? 'Espace' : 'Print'}
                  </span>
                  <span className={`ud-status is-${row.status}`}>
                    <StatusIcon status={row.status} />
                    {STATUS_LABEL[row.status]}
                  </span>
                </button>

                <div className="ud-body">
                  <div className="ud-title-row">
                    <button
                      type="button"
                      className="ud-title"
                      onClick={() => openRow(row)}
                      title={row.name}
                    >
                      {row.name}
                    </button>
                  </div>
                  <span className="ud-client">{row.clientName || 'Sans client'}</span>
                  <div className="ud-meta">
                    <b title={row.meta}>{row.meta}</b>
                    <span className="ud-sep">·</span>
                    <span>Modifié {relativeTime(row.updatedAt)}</span>
                  </div>
                </div>

                <div className="ud-foot">
                  <button type="button" className="ud-open" onClick={() => openRow(row)}>
                    Ouvrir
                    <ArrowRight aria-hidden="true" />
                  </button>
                  <div className="ud-card-actions">
                    <button
                      type="button"
                      className="ud-icon-btn"
                      aria-label={`Renommer ${row.name}`}
                      title="Renommer, modifier le client"
                      onClick={() => openEdit(row)}
                    >
                      <Pencil aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="ud-icon-btn"
                      aria-label={`Dupliquer ${row.name}`}
                      title="Dupliquer"
                      onClick={() => handleDuplicate(row)}
                    >
                      <Copy aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="ud-icon-btn"
                      aria-label={`Exporter ${row.name}`}
                      title="Exporter une sauvegarde .json"
                      onClick={() => {
                        void handleExport(row);
                      }}
                    >
                      <Download aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="ud-icon-btn is-danger"
                      aria-label={`Supprimer ${row.name}`}
                      title="Supprimer"
                      onClick={() => setDeleteTarget(row)}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="ud-empty">
            <div className="ud-empty-icon" aria-hidden="true">
              <FolderOpen />
            </div>
            <h2>Votre premier projet commence ici</h2>
            <p>
              Créez un espace à habiller ou un livret à imprimer. Tout est enregistré sur cet appareil,
              et vous pouvez le retrouver ailleurs avec une clé de sauvegarde.
            </p>
            <button type="button" className="mz-primary" onClick={openCreate}>
              <Plus aria-hidden="true" />
              Nouveau projet
            </button>
          </div>
        ) : (
          <div className="ud-empty">
            <div className="ud-empty-icon" aria-hidden="true">
              <Search />
            </div>
            <h2>Aucun projet ne correspond</h2>
            <p>Essayez un autre mot-clé ou changez de filtre.</p>
            <button
              type="button"
              className="mz-ghost-pill"
              onClick={() => {
                setSearch('');
                setFilter('all');
              }}
            >
              Effacer les filtres
            </button>
          </div>
        )}
      </div>

      {form && (
        <div
          className="mz-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setForm(null);
          }}
        >
          <div
            className="mz-modal-card ud-form-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ud-form-title"
          >
            <div className="ud-form-body">
              <button
                type="button"
                className="mz-icon-btn ud-form-close"
                aria-label="Fermer"
                onClick={() => setForm(null)}
              >
                <X aria-hidden="true" />
              </button>
              <span className="mz-eyebrow">
                {form.mode === 'create' ? 'Nouveau projet' : 'Modifier le projet'}
              </span>
              <h2 id="ud-form-title" className="ud-form-title">
                {form.mode === 'create' ? 'Que voulez-vous créer ?' : form.name}
              </h2>

              <form onSubmit={submitForm}>
                {form.mode === 'create' && (
                  <div className="ud-types" role="group" aria-label="Type de projet">
                    <button
                      type="button"
                      className="ud-type"
                      aria-pressed={form.kind === 'space'}
                      onClick={() => setForm({ ...form, kind: 'space' })}
                    >
                      <span className="ud-type-icon" aria-hidden="true">
                        <LayoutGrid />
                      </span>
                      <span className="ud-type-txt">
                        <strong>Espace 3D</strong>
                        <span>Stand, salon, boutique</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="ud-type"
                      aria-pressed={form.kind === 'print'}
                      onClick={() => setForm({ ...form, kind: 'print' })}
                    >
                      <span className="ud-type-icon" aria-hidden="true">
                        <BookOpen />
                      </span>
                      <span className="ud-type-txt">
                        <strong>Imprimé 3D</strong>
                        <span>Livret, brochure, faire-part</span>
                      </span>
                    </button>
                  </div>
                )}

                <label className="ud-field">
                  <span>Nom du projet</span>
                  <input
                    autoFocus
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Ex. Stand Salon"
                    aria-label="Nom du projet"
                  />
                </label>
                <label className="ud-field">
                  <span>Client (optionnel)</span>
                  <input
                    type="text"
                    value={form.clientName}
                    onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                    placeholder="Ex. Nom du client"
                    aria-label="Nom du client"
                  />
                </label>

                <div className="ud-form-actions">
                  <button type="button" className="mz-ghost-pill" onClick={() => setForm(null)}>
                    Annuler
                  </button>
                  <button type="submit" className="mz-primary">
                    {form.mode === 'create' ? 'Créer et ouvrir' : 'Enregistrer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Supprimer ce projet ?"
        description={`« ${deleteTarget?.name ?? ''} » sera retiré de cet appareil. Les liens clients déjà envoyés et leurs retours ne sont pas supprimés. Vous pourrez annuler avec ⌘Z dans l’éditeur si vous y êtes encore.`}
        cancelLabel="Garder"
        confirmLabel="Supprimer"
        tone="danger"
        onConfirm={() => {
          void confirmDelete();
        }}
        onClose={() => setDeleteTarget(null)}
      />

      <WorkspaceModal
        open={workspaceOpen}
        onClose={() => setWorkspaceOpen(false)}
        onConnected={handleConnected}
        onProfileChange={(profile) => setWorkspace(profile)}
      />
      <UsageStatsModal open={metricsOpen} onClose={() => setMetricsOpen(false)} />
      <PlanModal
        open={planOpen}
        onClose={() => setPlanOpen(false)}
        projectCount={rows.length}
      />
      <ClientLinksModal open={linksOpen} onClose={() => setLinksOpen(false)} />
      <FeedbackCenterModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
};

export default UnifiedDashboard;

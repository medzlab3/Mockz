// ─────────────────────────────────────────────────────────────
//  Espace de travail cloud « Mockz Espace » (compte léger, gratuit)
//  Pas de mot de passe : une clé d'espace aléatoire (103 bits)
//  identifie le compte. Elle se saisit sur un autre appareil pour
//  retrouver ses projets, et peut être copiée dans un gestionnaire
//  de mots de passe. Stockage Firestore Spark : aucun coût.
// ─────────────────────────────────────────────────────────────

import { ProjectData } from '../../types';
import { SpaceProject } from '../types';
import { fsCreateDoc, fsGetDoc, fsPatchDoc } from './firestoreRest';
import { ensureAssetUploaded } from './assets';
import { referencedAssetIds } from './snapshot';
import { getStoredAsset, putStoredAsset } from '../state/assetsStore';
import { loadProjectFromCloud, saveProjectToCloud } from '../../utils/cloudSync';
import {
  hasLocalPrintProject,
  listPrintProjects,
  loadPrintMeta,
  readPrintProject,
  summarizePrintProject,
  writePrintProjectLocal,
  PrintProjectMeta,
  PrintProjectSummary
} from '../../print/state/printProjects';
import {
  listSpaceProjects,
  loadDraft,
  normalizeSpaceProject,
  saveDraft,
  summarizeSpaceProject,
  SpaceProjectSummary
} from '../state/projectStore';

const PROFILE_KEY = 'mockz_space_workspace_v1';
const UPLOADED_KEY = 'mockz_space_uploaded_assets_v1';
const DELETED_KEY = 'mockz_space_deleted_ids_v1';
const KEY_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export const WORKSPACE_KEY_LENGTH = 20;
const PROJECT_DOC_FIELDS = ['workspaceKey', 'projectId', 'updatedAt', 'payload'];

export interface WorkspaceProfile {
  key: string;
  name: string;
  email?: string;
  createdAt: string;
  lastSyncAt?: string;
}

export interface CloudWorkspace {
  key: string;
  name: string;
  email?: string;
  createdAt: string;
  updatedAt: string;
  projects: SpaceProjectSummary[];
  printProjects: PrintProjectSummary[];
}

export interface SyncResult {
  pulled: number;
  pushed: number;
  workspace: CloudWorkspace;
}

// ── Clé d'espace ────────────────────────────────────────────

export function generateWorkspaceKey(): string {
  let out = '';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint8Array(WORKSPACE_KEY_LENGTH);
    crypto.getRandomValues(buf);
    for (let i = 0; i < WORKSPACE_KEY_LENGTH; i += 1) out += KEY_ALPHABET[buf[i] % KEY_ALPHABET.length];
    return out;
  }
  for (let i = 0; i < WORKSPACE_KEY_LENGTH; i += 1) {
    out += KEY_ALPHABET[Math.floor(Math.random() * KEY_ALPHABET.length)];
  }
  return out;
}

/** Normalise une clé saisie (majuscules, sans espaces ni tirets). */
export function normalizeWorkspaceKey(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidWorkspaceKey(raw: string): boolean {
  return normalizeWorkspaceKey(raw).length === WORKSPACE_KEY_LENGTH;
}

/** Validation d'une clé saisie par l'utilisateur (tirets et espaces tolérés). */
export function validateWorkspaceKeyInput(raw: string): boolean {
  return isValidWorkspaceKey(raw);
}

/** Affichage lisible : ABCD-EFGH-IJKL-MNOP-QRST */
export function formatWorkspaceKey(raw: string): string {
  const clean = normalizeWorkspaceKey(raw);
  return clean.match(/.{1,4}/g)?.join('-') ?? clean;
}

// ── Profil local (session du compte) ────────────────────────

export function loadWorkspaceProfile(): WorkspaceProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorkspaceProfile>;
    if (!parsed || typeof parsed.key !== 'string' || !isValidWorkspaceKey(parsed.key)) return null;
    return {
      key: normalizeWorkspaceKey(parsed.key),
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : 'Mon espace',
      ...(parsed.email ? { email: parsed.email } : {}),
      createdAt: parsed.createdAt || new Date().toISOString(),
      ...(parsed.lastSyncAt ? { lastSyncAt: parsed.lastSyncAt } : {})
    };
  } catch {
    return null;
  }
}

export function saveWorkspaceProfile(profile: WorkspaceProfile | null): void {
  try {
    if (!profile) localStorage.removeItem(PROFILE_KEY);
    else localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    /* stockage indisponible */
  }
}

export function leaveCloudWorkspace(): void {
  saveWorkspaceProfile(null);
}

// ── Suppressions en attente de synchro (tombstones) ─────────

function loadDeletedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveDeletedIds(ids: Set<string>): void {
  try {
    if (ids.size === 0) localStorage.removeItem(DELETED_KEY);
    else localStorage.setItem(DELETED_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    /* ignore */
  }
}

export function markProjectDeleted(projectId: string): void {
  const ids = loadDeletedIds();
  ids.add(projectId);
  saveDeletedIds(ids);
}

export function clearDeletedProject(projectId: string): void {
  const ids = loadDeletedIds();
  if (ids.delete(projectId)) saveDeletedIds(ids);
}

// ── Cache des assets déjà envoyés ───────────────────────────

function loadUploadedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(UPLOADED_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveUploadedIds(ids: Set<string>): void {
  try {
    localStorage.setItem(UPLOADED_KEY, JSON.stringify(Array.from(ids).slice(-400)));
  } catch {
    /* ignore */
  }
}

async function uploadProjectAssets(
  project: SpaceProject,
  onProgress?: (done: number, total: number) => void
): Promise<string[]> {
  const ids = referencedAssetIds(project);
  const uploaded = loadUploadedIds();
  const failed: string[] = [];
  let done = 0;
  for (const id of ids) {
    if (!uploaded.has(id)) {
      try {
        const stored = await getStoredAsset(id);
        if (!stored?.dataUrl) {
          failed.push(id);
        } else {
          await ensureAssetUploaded(id, stored.dataUrl);
          uploaded.add(id);
        }
      } catch (err) {
        console.warn('[Mockz Espace] Asset non synchronisé :', id, err);
        failed.push(id);
      }
    }
    done += 1;
    onProgress?.(done, ids.length);
  }
  saveUploadedIds(uploaded);
  return failed;
}

// ── Documents cloud ─────────────────────────────────────────

function projectDocId(key: string, projectId: string): string {
  return `${key}_${projectId}`;
}

function toCloudWorkspace(key: string, data: Record<string, any>): CloudWorkspace {
  const projects: SpaceProjectSummary[] = Array.isArray(data.projects)
    ? (data.projects as SpaceProjectSummary[]).filter((p) => !!p && typeof p.id === 'string')
    : [];
  const printProjects: PrintProjectSummary[] = Array.isArray(data.printProjects)
    ? (data.printProjects as PrintProjectSummary[]).filter((p) => !!p && typeof p.id === 'string')
    : [];
  return {
    key,
    name: typeof data.name === 'string' ? data.name : 'Mon espace',
    ...(typeof data.email === 'string' && data.email ? { email: data.email } : {}),
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : '',
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
    projects,
    printProjects
  };
}

export async function fetchCloudWorkspace(key: string): Promise<CloudWorkspace | null> {
  const clean = normalizeWorkspaceKey(key);
  if (!isValidWorkspaceKey(clean)) return null;
  const data = await fsGetDoc(`spaceWorkspaces/${clean}`);
  if (!data) return null;
  return toCloudWorkspace(clean, data);
}

export async function createCloudWorkspace(name: string, email = ''): Promise<WorkspaceProfile> {
  const cleanName = name.trim() || 'Mon espace';
  const cleanEmail = email.trim();
  const key = generateWorkspaceKey();
  const now = new Date().toISOString();
  await fsCreateDoc('spaceWorkspaces', key, {
    name: cleanName,
    ...(cleanEmail ? { email: cleanEmail } : {}),
    createdAt: now,
    updatedAt: now,
    projects: [],
    printProjects: []
  });
  const profile: WorkspaceProfile = {
    key,
    name: cleanName,
    ...(cleanEmail ? { email: cleanEmail } : {}),
    createdAt: now,
    lastSyncAt: now
  };
  saveWorkspaceProfile(profile);
  return profile;
}

export async function joinCloudWorkspace(
  rawKey: string
): Promise<{ profile: WorkspaceProfile; workspace: CloudWorkspace }> {
  const key = normalizeWorkspaceKey(rawKey);
  if (!isValidWorkspaceKey(key)) {
    throw new Error('Clé d’espace invalide : 20 caractères attendus.');
  }
  const workspace = await fetchCloudWorkspace(key);
  if (!workspace) {
    throw new Error(
      'Aucun espace ne correspond à cette clé. Vérifiez la saisie (20 caractères, lettres et chiffres).'
    );
  }
  const profile: WorkspaceProfile = {
    key,
    name: workspace.name,
    ...(workspace.email ? { email: workspace.email } : {}),
    createdAt: workspace.createdAt || new Date().toISOString(),
    lastSyncAt: new Date().toISOString()
  };
  saveWorkspaceProfile(profile);
  return { profile, workspace };
}

async function writeWorkspaceIndex(
  profile: WorkspaceProfile,
  projects: SpaceProjectSummary[],
  printProjects: PrintProjectSummary[] = []
): Promise<void> {
  await fsPatchDoc(
    `spaceWorkspaces/${profile.key}`,
    { projects, printProjects, updatedAt: new Date().toISOString() },
    ['projects', 'printProjects', 'updatedAt']
  );
}

async function pushProjectDoc(profile: WorkspaceProfile, project: SpaceProject): Promise<void> {
  const docId = projectDocId(profile.key, project.id);
  const fields = {
    workspaceKey: profile.key,
    projectId: project.id,
    updatedAt: project.updatedAt,
    payload: project
  };
  const created = await fsCreateDoc('spaceProjects', docId, fields);
  if (created === 'exists') {
    await fsPatchDoc(`spaceProjects/${docId}`, fields, PROJECT_DOC_FIELDS);
  }
}

async function fetchProjectDoc(
  key: string,
  projectId: string
): Promise<SpaceProject | null> {
  const doc = await fsGetDoc(`spaceProjects/${projectDocId(key, projectId)}`);
  if (!doc || !doc.payload || typeof doc.payload !== 'object') return null;
  return normalizeSpaceProject(doc.payload as Partial<SpaceProject>, projectId);
}

/** Télécharge dans IndexedDB les visuels référencés absents de cet appareil. */
export async function downloadProjectAssets(project: SpaceProject): Promise<number> {
  const ids = referencedAssetIds(project);
  const metaById = new Map((project.assets || []).map((a) => [a.id, a]));
  let downloaded = 0;
  for (const id of ids) {
    try {
      const existing = await getStoredAsset(id);
      if (existing?.dataUrl) continue;
      const doc = await fsGetDoc(`spaceAssets/${id}`);
      const dataUrl = doc?.dataUrl;
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) continue;
      const meta = metaById.get(id) || {
        id,
        name: `Visuel ${id.slice(0, 6)}`,
        mime: 'image/webp',
        width: 1,
        height: 1,
        hasAlpha: true
      };
      await putStoredAsset({ id, meta, dataUrl });
      downloaded += 1;
    } catch (err) {
      console.warn('[Mockz Espace] Téléchargement asset impossible :', id, err);
    }
  }
  return downloaded;
}

/** Synchronisation bidirectionnelle : récupère le plus récent, envoie le plus récent. */
export async function syncAllWorkspace(
  onProgress?: (label: string) => void
): Promise<SyncResult> {
  const profile = loadWorkspaceProfile();
  if (!profile) throw new Error('Aucun espace de travail connecté sur cet appareil.');
  onProgress?.('Connexion à votre espace…');
  const workspace = await fetchCloudWorkspace(profile.key);
  if (!workspace) {
    throw new Error(
      'Votre espace cloud est introuvable. Vérifiez votre connexion ou reconnectez votre clé.'
    );
  }

  let pulled = 0;
  let pushed = 0;
  const deleted = loadDeletedIds();
  const hadRemoteDeleted =
    workspace.projects.some((p) => deleted.has(p.id)) ||
    workspace.printProjects.some((p) => deleted.has(p.id));
  const nextProjects: SpaceProjectSummary[] = workspace.projects.filter(
    (p) => !deleted.has(p.id)
  );
  const nextPrintProjects: PrintProjectSummary[] = workspace.printProjects.filter(
    (p) => !deleted.has(p.id)
  );

  // 1) Projets distants manquants ou plus récents → import local
  for (const meta of workspace.projects) {
    if (deleted.has(meta.id)) continue;
    onProgress?.(`Vérification de « ${meta.name} »…`);
    let remote: SpaceProject | null = null;
    try {
      remote = await fetchProjectDoc(profile.key, meta.id);
    } catch (err) {
      console.warn('[Mockz Espace] Projet distant illisible :', meta.id, err);
    }
    if (!remote) continue;
    const local = loadDraft(meta.id);
    if (!local || remote.updatedAt > local.updatedAt) {
      if (local?.share && !remote.share) remote.share = local.share;
      await downloadProjectAssets(remote);
      saveDraft(remote);
      pulled += 1;
    }
  }

  // 2) Projets locaux absents ou plus récents → envoi cloud
  for (const summary of listSpaceProjects()) {
    const local = loadDraft(summary.id);
    if (!local) continue;
    const remoteMeta = workspace.projects.find((p) => p.id === local.id);
    if (remoteMeta && remoteMeta.updatedAt >= local.updatedAt) continue;
    onProgress?.(`Envoi de « ${local.name} »…`);
    try {
      await uploadProjectAssets(local);
      await pushProjectDoc(profile, local);
      const idx = nextProjects.findIndex((p) => p.id === local.id);
      const s = summarizeSpaceProject(local);
      if (idx >= 0) nextProjects[idx] = s;
      else nextProjects.push(s);
      pushed += 1;
    } catch (err) {
      console.warn('[Mockz Espace] Envoi projet impossible :', local.id, err);
      throw err;
    }
  }

  nextProjects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  // 3) Projets Print distants plus récents (ou absents) → import local
  for (const meta of workspace.printProjects) {
    if (deleted.has(meta.id)) continue;
    onProgress?.(`Vérification de « ${meta.name} » (Print)…`);
    let remote: ProjectData | null = null;
    try {
      remote = await loadProjectFromCloud(meta.id);
    } catch (err) {
      console.warn('[Mockz Print] Projet cloud illisible :', meta.id, err);
    }
    const localProject = readPrintProject(meta.id);
    if (remote && (!localProject || remote.updatedAt > localProject.updatedAt)) {
      const localMeta = loadPrintMeta(meta.id);
      writePrintProjectLocal(meta.id, {
        settings: remote.settings,
        pages: remote.pages,
        comments: remote.comments || [],
        batApproval: remote.batApproval ?? null,
        meta: {
          id: meta.id,
          name: remote.name || localMeta.name || meta.name,
          ...(remote.clientName || localMeta.clientName || meta.clientName
            ? { clientName: remote.clientName || localMeta.clientName || meta.clientName }
            : {}),
          createdAt: remote.createdAt || localMeta.createdAt || meta.createdAt,
          updatedAt: remote.updatedAt
        }
      });
      const restored = summarizePrintProject(loadPrintMeta(meta.id));
      const idx = nextPrintProjects.findIndex((p) => p.id === meta.id);
      if (idx >= 0) nextPrintProjects[idx] = restored;
      else nextPrintProjects.push(restored);
      pulled += 1;
    } else if (!remote && !hasLocalPrintProject(meta.id)) {
      // Fiche créée sur un autre appareil et jamais ouverte : on garde le nom localement
      const metaToSave: PrintProjectMeta = {
        id: meta.id,
        name: meta.name || 'Projet Print',
        ...(meta.clientName ? { clientName: meta.clientName } : {}),
        createdAt: meta.createdAt || new Date().toISOString(),
        updatedAt: meta.updatedAt || new Date().toISOString()
      };
      writePrintProjectLocal(meta.id, { meta: metaToSave });
      pulled += 1;
    }
  }

  // 4) Projets Print locaux absents ou plus récents → envoi cloud
  for (const summary of listPrintProjects()) {
    if (deleted.has(summary.id)) continue;
    const remoteMeta = workspace.printProjects.find((p) => p.id === summary.id);
    if (remoteMeta && remoteMeta.updatedAt >= summary.updatedAt) continue;
    onProgress?.(`Envoi de « ${summary.name} » (Print)…`);
    const data = readPrintProject(summary.id);
    if (data) {
      const ok = await saveProjectToCloud(summary.id, {
        ...data,
        name: summary.name,
        clientName: summary.clientName,
        createdAt: summary.createdAt,
        updatedAt: summary.updatedAt
      });
      if (!ok) {
        throw new Error(`Envoi du projet Print « ${summary.name} » impossible.`);
      }
    }
    const idx = nextPrintProjects.findIndex((p) => p.id === summary.id);
    if (idx >= 0) nextPrintProjects[idx] = summary;
    else nextPrintProjects.push(summary);
    pushed += 1;
  }

  nextPrintProjects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (pushed > 0 || pulled > 0 || hadRemoteDeleted) {
    await writeWorkspaceIndex(profile, nextProjects, nextPrintProjects);
  }
  if (deleted.size > 0) saveDeletedIds(new Set());

  const now = new Date().toISOString();
  const updatedProfile: WorkspaceProfile = { ...profile, lastSyncAt: now };
  saveWorkspaceProfile(updatedProfile);
  return {
    pulled,
    pushed,
    workspace: {
      ...workspace,
      projects: nextProjects,
      printProjects: nextPrintProjects,
      updatedAt: now
    }
  };
}

/** Envoie un seul projet (utilisé par la sauvegarde automatique de l'éditeur). */
export async function pushProjectToCloud(project: SpaceProject): Promise<WorkspaceProfile> {
  const profile = loadWorkspaceProfile();
  if (!profile) throw new Error('Aucun espace de travail connecté.');
  await uploadProjectAssets(project);
  await pushProjectDoc(profile, project);
  const workspace = await fetchCloudWorkspace(profile.key);
  const summary = summarizeSpaceProject(project);
  const projects = (workspace?.projects || []).filter((p) => p.id !== project.id);
  projects.push(summary);
  projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  try {
    await writeWorkspaceIndex(profile, projects, workspace?.printProjects || []);
  } catch (err) {
    console.warn('[Mockz Espace] Index workspace non mis à jour :', err);
  }
  const now = new Date().toISOString();
  const updated: WorkspaceProfile = { ...profile, lastSyncAt: now };
  saveWorkspaceProfile(updated);
  return updated;
}

/** Met à jour la fiche d'un projet Print dans l'index de l'espace de travail connecté. */
export async function pushPrintProjectSummaryToCloud(
  summary: PrintProjectSummary
): Promise<void> {
  const profile = loadWorkspaceProfile();
  if (!profile) return;
  try {
    const workspace = await fetchCloudWorkspace(profile.key);
    if (!workspace) return;
    const printProjects = workspace.printProjects.filter((p) => p.id !== summary.id);
    printProjects.push(summary);
    printProjects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    await writeWorkspaceIndex(profile, workspace.projects, printProjects);
    saveWorkspaceProfile({ ...profile, lastSyncAt: new Date().toISOString() });
  } catch (err) {
    console.warn('[Mockz Print] Index workspace non mis à jour :', err);
  }
}

/** Retire un projet supprimé de l'index cloud (le document projet reste en archive). */
export async function removeProjectFromCloud(projectId: string): Promise<void> {
  const profile = loadWorkspaceProfile();
  if (!profile) return;
  const workspace = await fetchCloudWorkspace(profile.key);
  if (!workspace) return;
  const projects = workspace.projects.filter((p) => p.id !== projectId);
  const printProjects = workspace.printProjects.filter((p) => p.id !== projectId);
  await writeWorkspaceIndex(profile, projects, printProjects);
}

export function workspaceProjectCountLabel(n: number): string {
  return `${n} projet${n > 1 ? 's' : ''}`;
}

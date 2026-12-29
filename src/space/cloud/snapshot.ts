// ─────────────────────────────────────────────────────────────
//  Snapshot publié & helpers purs du partage (testables Vitest)
// ─────────────────────────────────────────────────────────────

import {
  AssetMeta,
  FreePanelItem,
  FurnitureItem,
  PanelRun,
  SpaceProject,
  SpaceSnapshot,
  Stand,
  VenueSpec,
  WallId
} from '../types';
import { pillarFaceBrands } from '../furniture';
import { sanitizeShareOptions } from '../shareLink';

export const SHARE_ID_LENGTH = 16;
const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export function makeShareId(): string {
  const bytes = new Uint8Array(SHARE_ID_LENGTH);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (const b of bytes) out += BASE62[b % BASE62.length];
  return out;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Photo immuable du projet (sans données locales ni dataURL d'images). */
export function buildSnapshot(project: SpaceProject): SpaceSnapshot {
  return {
    schemaVersion: 1,
    id: project.id,
    name: project.name || 'Mon espace',
    ...(project.clientName ? { clientName: project.clientName } : {}),
    venue: cloneJson(project.venue),
    annexes: cloneJson(project.annexes ?? []),
    runs: cloneJson(project.runs),
    stands: cloneJson(project.stands ?? []),
    tour: cloneJson(project.tour),
    views: cloneJson(project.views),
    ambience: project.ambience,
    assets: cloneJson(project.assets),
    furniture: cloneJson(project.furniture ?? []),
    freePanels: cloneJson(project.freePanels ?? []),
    ...(project.droneSettings ? { droneSettings: cloneJson(project.droneSettings) } : {}),
    ...(project.immersionSettings
      ? { immersionSettings: cloneJson(project.immersionSettings) }
      : {})
  };
}

type AssetSource = {
  venue: Pick<VenueSpec, 'doors'>;
  annexes?: SpaceProject['annexes'];
  runs: PanelRun[];
  stands?: Stand[];
  furniture?: FurnitureItem[];
  freePanels?: FreePanelItem[];
  assets?: AssetMeta[];
};

/** Identifiants d'assets réellement référencés (visuels, enseignes, portails, stands). */
export function referencedAssetIds(source: AssetSource): string[] {
  const ids = new Set<string>();
  for (const run of source.runs || []) {
    for (const panel of run.panels || []) {
      if (panel.visual?.assetId) ids.add(panel.visual.assetId);
      if (panel.outerVisual?.assetId) ids.add(panel.outerVisual.assetId);
    }
  }
  for (const door of source.venue?.doors || []) {
    if (door.signAssetId) ids.add(door.signAssetId);
    if (door.svgAssetId) ids.add(door.svgAssetId);
  }
  for (const annex of source.annexes || []) {
    for (const door of annex.doors || []) {
      if (door.signAssetId) ids.add(door.signAssetId);
      if (door.svgAssetId) ids.add(door.svgAssetId);
    }
  }
  for (const stand of source.stands || []) {
    if (stand.branding?.faceAssetId) ids.add(stand.branding.faceAssetId);
    if (stand.branding?.logoAssetId) ids.add(stand.branding.logoAssetId);
  }
  for (const fp of source.freePanels || []) {
    if (fp.visual?.assetId) ids.add(fp.visual.assetId);
    if (fp.outerVisual?.assetId) ids.add(fp.outerVisual.assetId);
  }
  for (const fur of source.furniture || []) {
    if (fur.kind === 'pillar') {
      for (const face of pillarFaceBrands(fur)) {
        if (face.mode === 'logo' && face.assetId) ids.add(face.assetId);
      }
    } else if (fur.brandMode === 'logo' && fur.brandAssetId) {
      ids.add(fur.brandAssetId);
    }
    if (fur.decorAssetId) ids.add(fur.decorAssetId);
    if (fur.archeSvgAssetId) ids.add(fur.archeSvgAssetId);
  }
  const known = source.assets ? new Set(source.assets.map((a) => a.id)) : null;
  return Array.from(ids)
    .filter((id) => !known || known.has(id))
    .sort();
}

/** Document Firestore `spaceShares/<id>` (champs partagés uniquement). */
export function buildShareDoc(
  project: SpaceProject,
  publishedAt: string,
  version: number
): Record<string, unknown> {
  return {
    projectId: project.id,
    publishedAt,
    version,
    snapshot: buildSnapshot(project),
    options: sanitizeShareOptions(project.shareOptions),
    variants: (project.variants ?? []).slice(0, 3)
  };
}

export function buildClientShareUrl(origin: string, pathname: string, shareId: string): string {
  return `${origin}${pathname}?app=space&view=client&s=${shareId}`;
}

export function buildLocalPreviewUrl(origin: string, pathname: string, projectId: string): string {
  return `${origin}${pathname}?app=space&view=client&preview=${encodeURIComponent(projectId)}`;
}

export function totalSnapshotPanels(snapshot: Pick<SpaceSnapshot, 'runs'>): number {
  return snapshot.runs.reduce((acc, run) => acc + run.panels.length, 0);
}

export function findPanelLocation(
  runs: PanelRun[],
  panelId: string
): { wall: WallId; index: number } | null {
  for (const run of runs) {
    const idx = run.panels.findIndex((p) => p.id === panelId);
    if (idx >= 0) return { wall: run.wall, index: idx + 1 };
  }
  return null;
}

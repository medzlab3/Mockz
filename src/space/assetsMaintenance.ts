// ─────────────────────────────────────────────────────────────
//  Entretien de la bibliothèque de visuels : comptage réel des
//  utilisations (panneaux, portes, stands, panneaux libres,
//  meubles…), visuels inutilisés, doublons, fusion des références.
// ─────────────────────────────────────────────────────────────

import type { AssetMeta, SpaceProject } from './types';
import { pillarFaceBrands } from './furniture';

export type AssetUsageMap = Record<string, number>;

/** Compte chaque référence à un visuel dans tout le projet. */
export function assetUsage(project: Partial<SpaceProject>): AssetUsageMap {
  const usage: AssetUsageMap = {};
  const add = (id: string | null | undefined) => {
    if (!id) return;
    usage[id] = (usage[id] ?? 0) + 1;
  };
  for (const run of project.runs ?? []) {
    for (const panel of run.panels ?? []) {
      add(panel.visual?.assetId);
      add(panel.outerVisual?.assetId);
    }
  }
  for (const door of project.venue?.doors ?? []) {
    add(door.signAssetId);
    add(door.svgAssetId);
  }
  for (const annex of project.annexes ?? []) {
    for (const door of annex.doors ?? []) {
      add(door.signAssetId);
      add(door.svgAssetId);
    }
  }
  for (const stand of project.stands ?? []) {
    add(stand.branding?.faceAssetId);
    add(stand.branding?.logoAssetId);
  }
  for (const fp of project.freePanels ?? []) {
    add(fp.visual?.assetId);
    add(fp.outerVisual?.assetId);
  }
  for (const item of project.furniture ?? []) {
    if (item.kind === 'pillar') {
      for (const face of pillarFaceBrands(item)) {
        if (face.mode === 'logo') add(face.assetId);
      }
    } else if (item.brandMode === 'logo') {
      add(item.brandAssetId);
    }
    add(item.decorAssetId);
    add(item.archeSvgAssetId);
  }
  for (const asset of project.assets ?? []) {
    if (!(asset.id in usage)) usage[asset.id] = 0;
  }
  return usage;
}

export function unusedAssets(project: Pick<SpaceProject, 'assets'> & Partial<SpaceProject>): AssetMeta[] {
  const usage = assetUsage(project);
  return (project.assets ?? []).filter((a) => (usage[a.id] ?? 0) === 0);
}

function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/**
 * Groupes de visuels identiques : par contenu (hash du dataURL) quand les
 * données sont disponibles, sinon par nom + dimensions.
 */
export function duplicateAssetGroups(
  metas: AssetMeta[],
  assetData?: Record<string, string>
): AssetMeta[][] {
  const groups = new Map<string, AssetMeta[]>();
  for (const meta of metas) {
    const data = assetData?.[meta.id];
    const key = data
      ? `h:${fnv1a(data)}`
      : `m:${meta.name}|${meta.width}x${meta.height}|${meta.mime}|${meta.hasAlpha ? 1 : 0}`;
    const list = groups.get(key) ?? [];
    list.push(meta);
    groups.set(key, list);
  }
  return Array.from(groups.values()).filter((g) => g.length > 1);
}

/** Taille approximative en octets des dataURL (base64). */
export function assetsWeight(assetData: Record<string, string>, ids: string[]): number {
  let bytes = 0;
  for (const id of ids) {
    const url = assetData[id];
    if (!url) continue;
    const base64 = url.slice(url.indexOf(',') + 1);
    bytes += Math.round((base64.length * 3) / 4);
  }
  return bytes;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Réoriente toutes les références d'assets d'après une table
 * ancien identifiant → nouvel identifiant (fusion de doublons).
 */
export function replaceAssetIds(
  project: SpaceProject,
  mapping: Record<string, string>
): SpaceProject {
  if (Object.keys(mapping).length === 0) return project;
  const mapId = (id: string | null | undefined): string | null | undefined =>
    id && mapping[id] ? mapping[id] : id;
  const next = cloneJson(project);
  for (const run of next.runs ?? []) {
    for (const panel of run.panels ?? []) {
      if (panel.visual?.assetId) {
        panel.visual = { ...panel.visual, assetId: mapId(panel.visual.assetId) as string };
      }
      if (panel.outerVisual?.assetId) {
        panel.outerVisual = { ...panel.outerVisual, assetId: mapId(panel.outerVisual.assetId) as string };
      }
    }
  }
  for (const door of next.venue?.doors ?? []) {
    if (door.signAssetId) door.signAssetId = mapId(door.signAssetId) as string;
    if (door.svgAssetId) door.svgAssetId = mapId(door.svgAssetId) as string;
  }
  for (const annex of next.annexes ?? []) {
    for (const door of annex.doors ?? []) {
      if (door.signAssetId) door.signAssetId = mapId(door.signAssetId) as string;
      if (door.svgAssetId) door.svgAssetId = mapId(door.svgAssetId) as string;
    }
  }
  for (const stand of next.stands ?? []) {
    if (stand.branding?.faceAssetId) {
      stand.branding = { ...stand.branding, faceAssetId: mapId(stand.branding.faceAssetId) as string };
    }
    if (stand.branding?.logoAssetId) {
      stand.branding = { ...stand.branding, logoAssetId: mapId(stand.branding.logoAssetId) as string };
    }
  }
  for (const fp of next.freePanels ?? []) {
    if (fp.visual?.assetId) fp.visual = { ...fp.visual, assetId: mapId(fp.visual.assetId) as string };
    if (fp.outerVisual?.assetId) {
      fp.outerVisual = { ...fp.outerVisual, assetId: mapId(fp.outerVisual.assetId) as string };
    }
  }
  for (const item of next.furniture ?? []) {
    if (item.kind === 'pillar') {
      if (Array.isArray(item.faceBrands)) {
        item.faceBrands = item.faceBrands.map((face) =>
          face && face.mode === 'logo' && face.assetId && mapping[face.assetId]
            ? { ...face, assetId: mapping[face.assetId] }
            : face
        );
      } else if (item.brandAssetId && mapping[item.brandAssetId]) {
        item.brandAssetId = mapping[item.brandAssetId];
      }
    } else if (item.brandMode === 'logo' && item.brandAssetId && mapping[item.brandAssetId]) {
      item.brandAssetId = mapping[item.brandAssetId];
    }
    if (item.decorAssetId && mapping[item.decorAssetId]) item.decorAssetId = mapping[item.decorAssetId];
    if (item.archeSvgAssetId && mapping[item.archeSvgAssetId]) {
      item.archeSvgAssetId = mapping[item.archeSvgAssetId];
    }
  }
  return next;
}

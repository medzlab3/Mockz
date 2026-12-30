// Duplication de scène entière entre projets : copie, aperçu avant collage.
import type { SpaceProject } from './types';
import type { ClipboardPayload } from './clipboard';
import { buildClipboard, pasteIntoProject, type PasteResult } from './clipboard';

/** Copie toute la scène (mobilier, panneaux libres, zones) dans le presse-papiers. */
export function buildSceneClipboard(project: SpaceProject, now: Date = new Date()): ClipboardPayload | null {
  return buildClipboard(
    project,
    {
      furnitureIds: (project.furniture ?? []).map((f) => f.id),
      freePanelIds: (project.freePanels ?? []).map((f) => f.id),
      zoneIds: (project.zones ?? []).map((z) => z.id)
    },
    now
  );
}

export interface ScenePastePreview {
  sourceName: string;
  count: number;
  width: number;
  depth: number;
  center: { x: number; z: number };
  target: { x: number; z: number };
}

function payloadEnvelope(payload: ClipboardPayload): { width: number; depth: number; minX: number; maxX: number; minZ: number; maxZ: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const e of payload.items) {
    const it = e.item as { x: number; z: number; width?: number; depth?: number };
    const hw = Math.max(0.05, it.width ?? 0.4) / 2;
    const hd = Math.max(0.05, it.depth ?? 0.4) / 2;
    minX = Math.min(minX, it.x - hw);
    maxX = Math.max(maxX, it.x + hw);
    minZ = Math.min(minZ, it.z - hd);
    maxZ = Math.max(maxZ, it.z + hd);
  }
  if (!Number.isFinite(minX)) return { width: 0, depth: 0, minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  return { width: maxX - minX, depth: maxZ - minZ, minX, maxX, minZ, maxZ };
}

/** Descriptif d'aperçu avant collage (nom, nombre d'éléments, encombrement, position cible). */
export function previewScenePaste(
  payload: ClipboardPayload,
  target: { x: number; z: number } = { x: 0, z: 0 }
): ScenePastePreview {
  const env = payloadEnvelope(payload);
  return {
    sourceName: payload.sourceName,
    count: payload.items.length,
    width: Math.round(env.width * 100) / 100,
    depth: Math.round(env.depth * 100) / 100,
    center: { ...payload.center },
    target
  };
}

/** Colle la scène copiée à l'emplacement demandé (par défaut centre de l'espace). */
export function pasteSceneAt(
  project: SpaceProject,
  payload: ClipboardPayload,
  target?: { x: number; z: number }
): PasteResult {
  return pasteIntoProject(project, payload, target);
}

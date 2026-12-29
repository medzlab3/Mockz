// ─────────────────────────────────────────────────────────────
//  Publication d'un espace — snapshot immuable + assets
//  Le document spaceShares/<shareId> préserve comments & BAT
//  lors d'une republication (updateMask ciblé).
// ─────────────────────────────────────────────────────────────

import { SpaceProject } from '../types';
import { publishAssets } from './assets';
import { fsCreateDoc, fsGetDoc, fsPatchDoc } from './firestoreRest';
import { buildShareDoc, makeShareId } from './snapshot';

export interface PublishProgress {
  phase: 'assets' | 'share' | 'done';
  current: number;
  total: number;
  label: string;
}

export interface PublishResult {
  shareId: string;
  version: number;
  publishedAt: string;
  failedAssets: string[];
}

const SHARE_UPDATE_MASK = ['projectId', 'publishedAt', 'version', 'snapshot', 'options', 'variants'];

export async function publishSpace(
  project: SpaceProject,
  assetData: Record<string, string>,
  opts: {
    existingShareId?: string | null;
    onProgress?: (progress: PublishProgress) => void;
  } = {}
): Promise<PublishResult> {
  const { existingShareId = null, onProgress } = opts;

  onProgress?.({ phase: 'assets', current: 0, total: 1, label: 'Préparation des visuels…' });
  const assets = await publishAssets(project, assetData, (done, total) => {
    onProgress?.({
      phase: 'assets',
      current: done,
      total: Math.max(1, total),
      label:
        total > 0
          ? `Envoi des visuels ${done}/${total}`
          : 'Aucun visuel à envoyer'
    });
  });

  onProgress?.({ phase: 'share', current: 0, total: 1, label: 'Enregistrement de la publication…' });

  let shareId = existingShareId;
  let prevVersion = 0;
  let exists = false;

  if (shareId) {
    const existing = await fsGetDoc(`spaceShares/${shareId}`);
    if (existing) {
      exists = true;
      prevVersion = typeof existing.version === 'number' ? existing.version : 0;
    }
  }
  if (!shareId) shareId = makeShareId();

  let version = prevVersion + 1;
  let publishedAt = new Date().toISOString();
  let doc = buildShareDoc(project, publishedAt, version);

  if (exists) {
    // Seuls projectId / publishedAt / version / snapshot changent :
    // comments et batApproval du client restent intacts.
    await fsPatchDoc(`spaceShares/${shareId}`, doc, SHARE_UPDATE_MASK);
  } else {
    const created = await fsCreateDoc('spaceShares', shareId, doc);
    if (created === 'exists') {
      // Collision d'identifiant ou doc créé entre-temps : on met à jour proprement.
      const existing = await fsGetDoc(`spaceShares/${shareId}`);
      prevVersion = existing && typeof existing.version === 'number' ? existing.version : 0;
      version = prevVersion + 1;
      publishedAt = new Date().toISOString();
      doc = buildShareDoc(project, publishedAt, version);
      await fsPatchDoc(`spaceShares/${shareId}`, doc, SHARE_UPDATE_MASK);
    }
  }

  onProgress?.({ phase: 'done', current: 1, total: 1, label: 'Publication prête' });
  return { shareId, version, publishedAt, failedAssets: assets.failed };
}

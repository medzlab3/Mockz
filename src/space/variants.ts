// ─────────────────────────────────────────────────────────────
//  Variantes A/B/C : création depuis le brouillon, restauration,
//  vote du client (un vote par auteur) et copie éditable.
// ─────────────────────────────────────────────────────────────

import type {
  SpaceProject,
  SpaceSnapshot,
  SpaceVariantSnapshot,
  SpaceVote
} from './types';
import { buildSnapshot } from './cloud/snapshot';

export const MAX_VARIANTS = 3;
export const VARIANT_LETTERS = ['A', 'B', 'C'];

export function variantLetter(index: number): string {
  return VARIANT_LETTERS[index] ?? `V${index + 1}`;
}

export function defaultVariantName(index: number): string {
  return `Variante ${variantLetter(index)}`;
}

export function createVariant(
  project: SpaceProject,
  index: number,
  name?: string
): SpaceVariantSnapshot {
  const clean = (name ?? '').trim().slice(0, 40);
  return {
    id: `var_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: clean || defaultVariantName(index),
    createdAt: new Date().toISOString(),
    snapshot: buildSnapshot(project)
  };
}

/** Ajoute une variante (3 maximum) ; renvoie le projet inchangé si complet. */
export function addVariant(
  project: SpaceProject,
  name?: string
): { project: SpaceProject; added: boolean } {
  const list = project.variants ?? [];
  if (list.length >= MAX_VARIANTS) return { project, added: false };
  const variant = createVariant(project, list.length, name);
  return { project: { ...project, variants: [...list, variant] }, added: true };
}

export function removeVariant(project: SpaceProject, variantId: string): SpaceProject {
  return { ...project, variants: (project.variants ?? []).filter((v) => v.id !== variantId) };
}

export function renameVariant(project: SpaceProject, variantId: string, name: string): SpaceProject {
  const clean = name.trim().slice(0, 40);
  return {
    ...project,
    variants: (project.variants ?? []).map((v) =>
      v.id === variantId ? { ...v, name: clean || v.name } : v
    )
  };
}

/** Réapplique une variante au brouillon courant (garde id, lien, options, variantes). */
export function restoreVariant(project: SpaceProject, variantId: string): SpaceProject {
  const variant = (project.variants ?? []).find((v) => v.id === variantId);
  if (!variant) return project;
  const snap = variant.snapshot;
  const known = new Set(project.assets.map((a) => a.id));
  const assets = [...project.assets, ...(snap.assets ?? []).filter((a) => !known.has(a.id))];
  return {
    ...project,
    venue: snap.venue,
    annexes: snap.annexes ?? [],
    runs: snap.runs,
    stands: snap.stands ?? [],
    tour: snap.tour,
    views: snap.views,
    ambience: snap.ambience,
    assets,
    furniture: snap.furniture ?? [],
    freePanels: snap.freePanels ?? [],
    ...(snap.droneSettings ? { droneSettings: snap.droneSettings } : {}),
    ...(snap.immersionSettings ? { immersionSettings: snap.immersionSettings } : {}),
    updatedAt: new Date().toISOString()
  };
}

/** Un seul vote par auteur : un nouveau vote remplace le précédent. */
export function voteFor(
  votes: SpaceVote[] | undefined,
  variantId: string,
  author: string,
  at = new Date().toISOString()
): SpaceVote[] {
  const who = author.trim() || 'Client';
  return [...(votes ?? []).filter((v) => v.author !== who), { variantId, author: who, createdAt: at }];
}

export function tallyVotes(
  votes: SpaceVote[] | undefined,
  variants: Array<{ id: string; name: string }>
): Array<{ variantId: string; name: string; count: number; voters: string[] }> {
  return variants.map((v) => {
    const forVariant = (votes ?? []).filter((vote) => vote.variantId === v.id);
    return {
      variantId: v.id,
      name: v.name,
      count: forVariant.length,
      voters: forVariant.map((x) => x.author)
    };
  });
}

/** Projet local reconstruit depuis un instantané (copie éditable côté éditeur). */
export function projectFromSnapshot(
  snapshot: SpaceSnapshot,
  id: string,
  name?: string
): SpaceProject {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    id,
    name: name || snapshot.name || 'Espace copié',
    ...(snapshot.clientName ? { clientName: snapshot.clientName } : {}),
    venue: snapshot.venue,
    annexes: snapshot.annexes ?? [],
    runs: snapshot.runs,
    stands: snapshot.stands ?? [],
    tour: snapshot.tour,
    views: snapshot.views,
    ambience: snapshot.ambience,
    assets: snapshot.assets ?? [],
    furniture: snapshot.furniture ?? [],
    freePanels: snapshot.freePanels ?? [],
    ...(snapshot.droneSettings ? { droneSettings: snapshot.droneSettings } : {}),
    ...(snapshot.immersionSettings ? { immersionSettings: snapshot.immersionSettings } : {}),
    updatedAt: now
  };
}


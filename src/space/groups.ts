// ─────────────────────────────────────────────────────────────
//  Groupes d'éléments : nom, verrouillage, déplacement d'ensemble
//  et dissolution (les éléments sont conservés).
// ─────────────────────────────────────────────────────────────

import type { SpaceProject } from './types';

export interface GroupMeta {
  name?: string;
  locked?: boolean;
}

export interface GroupMember {
  type: 'furniture' | 'freePanel';
  id: string;
  x: number;
  z: number;
}

export type GroupProjectSlice = Pick<SpaceProject, 'furniture' | 'freePanels'> & {
  groupMeta?: Record<string, GroupMeta>;
};

export function groupMembers(project: GroupProjectSlice, gid: string): GroupMember[] {
  const out: GroupMember[] = [];
  for (const f of project.furniture ?? []) {
    if (f.groupId === gid) out.push({ type: 'furniture', id: f.id, x: f.x, z: f.z });
  }
  for (const p of project.freePanels ?? []) {
    if (p.groupId === gid) out.push({ type: 'freePanel', id: p.id, x: p.x, z: p.z });
  }
  return out;
}

export function groupName(project: GroupProjectSlice, gid: string): string {
  return project.groupMeta?.[gid]?.name?.trim() || 'Groupe sans nom';
}

export function isGroupLocked(project: GroupProjectSlice, gid: string | null | undefined): boolean {
  if (!gid) return false;
  return project.groupMeta?.[gid]?.locked === true;
}

export function renameGroup<T extends GroupProjectSlice>(project: T, gid: string, name: string): T {
  const clean = name.trim().slice(0, 40);
  const meta = { ...(project.groupMeta ?? {}) };
  meta[gid] = { ...(meta[gid] ?? {}), name: clean || undefined };
  return { ...project, groupMeta: meta } as T;
}

export function setGroupLocked<T extends GroupProjectSlice>(
  project: T,
  gid: string,
  locked: boolean
): T {
  const meta = { ...(project.groupMeta ?? {}) };
  meta[gid] = { ...(meta[gid] ?? {}), locked };
  return { ...project, groupMeta: meta } as T;
}

/** Dissout le groupe : les éléments restent en place, sans groupe. */
export function dissolveGroup(project: SpaceProject, gid: string): SpaceProject {
  const meta = { ...(project.groupMeta ?? {}) };
  delete meta[gid];
  return {
    ...project,
    groupMeta: Object.keys(meta).length > 0 ? meta : undefined,
    furniture: (project.furniture ?? []).map((f) =>
      f.groupId === gid ? { ...f, groupId: null } : f
    ),
    freePanels: (project.freePanels ?? []).map((f) =>
      f.groupId === gid ? { ...f, groupId: null } : f
    )
  };
}

/** Déplace tout le groupe de (dx, dz), sauf s'il est verrouillé. */
export function moveGroup(
  project: GroupProjectSlice,
  gid: string,
  dx: number,
  dz: number
): GroupProjectSlice {
  if (isGroupLocked(project, gid)) return project;
  const round = (v: number) => Math.round(v * 100) / 100;
  return {
    ...project,
    furniture: (project.furniture ?? []).map((f) =>
      f.groupId === gid && !f.locked ? { ...f, x: round(f.x + dx), z: round(f.z + dz) } : f
    ),
    freePanels: (project.freePanels ?? []).map((f) =>
      f.groupId === gid && !f.locked ? { ...f, x: round(f.x + dx), z: round(f.z + dz) } : f
    )
  };
}

/** Identifiants d'éléments appartenant à un groupe verrouillé. */
export function lockedGroupIds(project: GroupProjectSlice, ids: Iterable<string>): Set<string> {
  const wanted = new Set(ids);
  const out = new Set<string>();
  for (const f of project.furniture ?? []) {
    if (wanted.has(f.id) && isGroupLocked(project, f.groupId)) out.add(f.id);
  }
  for (const p of project.freePanels ?? []) {
    if (wanted.has(p.id) && isGroupLocked(project, p.groupId)) out.add(p.id);
  }
  return out;
}

// ─────────────────────────────────────────────────────────────
//  Offre et déblocages : version gratuite finement limitée
//  (3 projets, export image Full HD avec filigrane discret) et
//  déblocage Pro ou par pack via un code d'activation hors ligne.
//  Aucun serveur, aucun coût fixe : le code est vérifié localement.
// ─────────────────────────────────────────────────────────────

export type PlanTier = 'free' | 'pro';

export interface Entitlements {
  pro: boolean;
  /** Identifiants de packs de contenus débloqués (food, stage, outdoor…). */
  packs: string[];
}

export const PLAN_KEY = 'mockz_plan_v1';

/**
 * Mise en vente désactivée pour l'instant : tout est ouvert (équivalent Pro,
 * sans filigrane ni quota) et l'entrée « Offre et packs » est masquée.
 * Passer à true pour réactiver les limites, les packs et les codes.
 */
export const BILLING_ENABLED = false;

export const FREE_LIMITS = {
  /** Projets (Espace + Print) en version gratuite. */
  maxProjects: 3,
  /** Côté long maximal des exports d'image sans Pro (px). */
  maxImageLongSide: 1920,
  /** Filigrane discret « Mockz » sur les exports d'image gratuits. */
  watermark: true
} as const;

export const WATERMARK_TEXT = 'Mockz';

/** Identifiants de packs reconnus par les codes d'activation (majuscules). */
export const PACK_CODE_TARGETS: Record<string, string> = {
  FOOD: 'food',
  STAGE: 'stage',
  OUTDOOR: 'outdoor',
  GREEN: 'green',
  DECOR: 'decor',
  GAMES: 'games'
};

const SECRET = 'mockz-atelier-montee-en-gamme';

function fnv(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function checksum(payload: string): string {
  const a = fnv(`${payload}:${SECRET}`);
  const b = fnv(`${SECRET}:${payload}:2`);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  let x = a;
  let y = b;
  for (let i = 0; i < 4; i += 1) {
    out += alphabet[x % 32];
    x = Math.floor(x / 32) + y;
    y = Math.imul(y, 1103515245) >>> 0;
  }
  return out;
}

/** Génère un code d'activation (à remettre après achat) : PRO ou pack. */
export function makeUnlockCode(target: string): string {
  const key = target.trim().toUpperCase();
  const payload = key === 'PRO' ? 'PRO' : PACK_CODE_TARGETS[key] ? key : key;
  return `MZ-${payload}-${checksum(payload)}`;
}

export interface ParsedCode {
  kind: 'pro' | 'pack';
  packId?: string;
  code: string;
}

export function verifyUnlockCode(raw: string): ParsedCode | null {
  const code = raw.trim().toUpperCase();
  const m = /^MZ-([A-Z]+)-([A-Z0-9]{4})$/.exec(code);
  if (!m) return null;
  const payload = m[1];
  if (m[2] !== checksum(payload)) return null;
  if (payload === 'PRO') return { kind: 'pro', code };
  const packId = PACK_CODE_TARGETS[payload];
  if (!packId) return null;
  return { kind: 'pack', packId, code };
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Droits effectivement appliqués dans l'interface : tant que la mise en vente
 * est désactivée, tout est débloqué (Pro) pour ne jamais bloquer l'atelier.
 */
export function effectiveEntitlements(storage?: StorageLike | null): Entitlements {
  if (!BILLING_ENABLED) return { pro: true, packs: [] };
  return readEntitlements(storage);
}

export function defaultEntitlements(): Entitlements {
  return { pro: false, packs: [] };
}

export function readEntitlements(storage?: StorageLike | null): Entitlements {
  try {
    const st = storage ?? defaultStorage();
    const raw = st?.getItem(PLAN_KEY);
    if (!raw) return defaultEntitlements();
    const parsed = JSON.parse(raw) as Partial<Entitlements>;
    return {
      pro: parsed.pro === true,
      packs: Array.isArray(parsed.packs)
        ? Array.from(new Set(parsed.packs.filter((p) => typeof p === 'string')))
        : []
    };
  } catch {
    return defaultEntitlements();
  }
}

export function saveEntitlements(ent: Entitlements, storage?: StorageLike | null): void {
  try {
    const st = storage ?? defaultStorage();
    st?.setItem(
      PLAN_KEY,
      JSON.stringify({ pro: ent.pro === true, packs: Array.from(new Set(ent.packs)) })
    );
  } catch {
    /* ignore */
  }
}

export interface ActivationResult {
  ok: boolean;
  entitlements: Entitlements;
  message: string;
}

export function activateUnlockCode(
  raw: string,
  storage?: StorageLike | null
): ActivationResult {
  const parsed = verifyUnlockCode(raw);
  const current = readEntitlements(storage);
  if (!parsed) {
    return { ok: false, entitlements: current, message: 'Code d’activation invalide.' };
  }
  if (parsed.kind === 'pro') {
    const next: Entitlements = { pro: true, packs: [...current.packs] };
    saveEntitlements(next, storage);
    return { ok: true, entitlements: next, message: 'Mockz Pro activé sur cet appareil.' };
  }
  if (current.packs.includes(parsed.packId as string)) {
    return { ok: true, entitlements: current, message: 'Ce pack est déjà débloqué.' };
  }
  const next: Entitlements = { pro: current.pro, packs: [...current.packs, parsed.packId as string] };
  saveEntitlements(next, storage);
  return { ok: true, entitlements: next, message: 'Pack débloqué sur cet appareil.' };
}

/** Peut-on créer un nouveau projet avec le plan courant ? */
export function canCreateProject(currentCount: number, ent: Entitlements): boolean {
  if (ent.pro) return true;
  return currentCount < FREE_LIMITS.maxProjects;
}

/** Côté long maximal autorisé pour un export d'image. */
export function maxImageLongSide(ent: Entitlements): number {
  return ent.pro ? 4096 : FREE_LIMITS.maxImageLongSide;
}

export function qualityUnlocked(longSide: number, ent: Entitlements): boolean {
  return longSide <= maxImageLongSide(ent);
}

/** Texte du filigrane discret des exports gratuits (null si Pro). */
export function watermarkFor(ent: Entitlements): string | null {
  return ent.pro ? null : WATERMARK_TEXT;
}

export function projectQuotaLabel(currentCount: number, ent: Entitlements): string {
  if (ent.pro) return `${currentCount} projet${currentCount > 1 ? 's' : ''} · illimité (Pro)`;
  return `${currentCount} / ${FREE_LIMITS.maxProjects} projets (offre gratuite)`;
}

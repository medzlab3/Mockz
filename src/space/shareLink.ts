// ─────────────────────────────────────────────────────────────
//  Lien client enrichi : rôles, mot de passe, expiration,
//  filigrane, permissions et validations par étape.
//  Logique pure, testée (Vitest).
// ─────────────────────────────────────────────────────────────

import type { ClientStep, ShareLinkOptions, ShareRole, SpaceValidation } from './types';

export const DEFAULT_SHARE_OPTIONS: ShareLinkOptions = {
  role: 'guest',
  passwordHash: null,
  expiresAt: null,
  watermark: null,
  webhookUrl: null,
  notifyEmail: null,
  step: null,
  messages: null
};

export const SHARE_ROLES: Array<{ id: ShareRole; label: string; hint: string }> = [
  {
    id: 'guest',
    label: 'Invité',
    hint: 'Consulte, commente, vote et valide les étapes.'
  },
  {
    id: 'reader',
    label: 'Lecteur',
    hint: 'Consulte seulement : aucun commentaire, vote ni validation.'
  },
  {
    id: 'editor',
    label: 'Éditeur',
    hint: 'Comme l’invité, plus la copie éditable du projet à ouvrir dans le studio.'
  }
];

export const CLIENT_STEPS: Array<{ id: ClientStep; label: string }> = [
  { id: 'espace', label: 'Espace et entrées' },
  { id: 'habiller', label: 'Habillage des murs' },
  { id: 'amenager', label: 'Aménagement et mobilier' },
  { id: 'presenter', label: 'Présentation et partage' }
];

function cleanString(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().slice(0, max);
  return v ? v : null;
}

export function sanitizeShareOptions(raw: unknown): ShareLinkOptions {
  const src = (raw ?? {}) as Partial<ShareLinkOptions>;
  const role: ShareRole =
    src.role === 'reader' || src.role === 'editor' || src.role === 'guest'
      ? src.role
      : 'guest';
  const expiresAt = cleanString(src.expiresAt, 40);
  const step = CLIENT_STEPS.some((s) => s.id === src.step) ? (src.step as ClientStep) : null;
  const messages = sanitizeShareMessages(src.messages);
  return {
    role,
    passwordHash: cleanString(src.passwordHash, 80),
    expiresAt: expiresAt && !Number.isNaN(Date.parse(expiresAt)) ? expiresAt : null,
    watermark: cleanString(src.watermark, 80),
    webhookUrl: cleanString(src.webhookUrl, 400),
    notifyEmail: cleanString(src.notifyEmail, 160),
    step,
    messages
  };
}

function sanitizeShareMessages(
  raw: unknown
): { fr?: { welcome?: string }; en?: { welcome?: string } } | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as { fr?: { welcome?: unknown }; en?: { welcome?: unknown } };
  const out: { fr?: { welcome?: string }; en?: { welcome?: string } } = {};
  for (const lang of ['fr', 'en'] as const) {
    const w = cleanString(src[lang]?.welcome, 200);
    if (w) out[lang] = { welcome: w };
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Empreinte FNV-1a salée en deux passes (protection simple, pas cryptographique). */
export function hashSharePassword(password: string): string {
  const input = `mockz:share:${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `mz1:${h1.toString(36)}:${h2.toString(36)}`;
}

export function verifySharePassword(password: string, hash: string | null | undefined): boolean {
  if (!hash) return true;
  return hashSharePassword(password) === hash;
}

export function isShareExpired(options: ShareLinkOptions | null | undefined, now = Date.now()): boolean {
  const iso = options?.expiresAt;
  if (!iso) return false;
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return false;
  return at < now;
}

export type ShareGateState = 'ok' | 'expired' | 'password';

/** Ce que doit montrer la vue client avant d'afficher la scène. */
export function shareGate(
  options: ShareLinkOptions | null | undefined,
  opts: { now?: number; unlocked?: boolean } = {}
): ShareGateState {
  const o = options ?? DEFAULT_SHARE_OPTIONS;
  if (isShareExpired(o, opts.now)) return 'expired';
  if (o.passwordHash && !opts.unlocked) return 'password';
  return 'ok';
}

export type ShareAction = 'view' | 'comment' | 'vote' | 'validate' | 'bat' | 'copy';

export function roleCan(role: ShareRole | undefined, action: ShareAction): boolean {
  const r = role ?? 'guest';
  if (action === 'view') return true;
  if (r === 'reader') return false;
  if (action === 'copy') return r === 'editor';
  return true;
}

export function defaultWatermark(name: string, clientName?: string): string {
  const a = (name || 'Mockz').trim();
  const b = (clientName || '').trim();
  return b ? `${a} · ${b}` : a;
}

export function validationFor(
  list: SpaceValidation[] | undefined,
  step: ClientStep
): SpaceValidation | null {
  return (list ?? []).find((v) => v.step === step) ?? null;
}

export function upsertValidation(
  list: SpaceValidation[] | undefined,
  entry: SpaceValidation
): SpaceValidation[] {
  const rest = (list ?? []).filter((v) => v.step !== entry.step);
  return [...rest, entry].sort(
    (a, b) => CLIENT_STEPS.findIndex((s) => s.id === a.step) - CLIENT_STEPS.findIndex((s) => s.id === b.step)
  );
}

export function validationSummary(list: SpaceValidation[] | undefined): { done: number; total: number } {
  const valid = new Set((list ?? []).map((v) => v.step));
  return { done: CLIENT_STEPS.filter((s) => valid.has(s.id)).length, total: CLIENT_STEPS.length };
}

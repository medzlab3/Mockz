// Relances automatiques : expiration proche du lien, commentaires sans réponse.
import type { SpaceShare } from './types';

export const REMINDER_EXPIRY_DAYS = 3;
export const REMINDER_STALE_COMMENT_DAYS = 2;
const DAY = 86_400_000;

export interface ReminderState {
  expiresInDays: number | null;
  expiringSoon: boolean;
  expired: boolean;
  staleComments: number;
  oldestOpenDays: number | null;
  needsReminder: boolean;
  reasons: string[];
}

export function shareReminderState(share: Pick<SpaceShare, 'options' | 'comments'>, now: Date = new Date()): ReminderState {
  const reasons: string[] = [];
  const exp = share.options?.expiresAt ? new Date(share.options.expiresAt) : null;
  let expiresInDays: number | null = null;
  let expiringSoon = false;
  let expired = false;
  if (exp && !Number.isNaN(exp.getTime())) {
    expiresInDays = Math.ceil((exp.getTime() - now.getTime()) / DAY);
    expired = exp.getTime() < now.getTime();
    expiringSoon = !expired && expiresInDays <= REMINDER_EXPIRY_DAYS;
    if (expired) reasons.push('Lien expiré');
    else if (expiringSoon) reasons.push(`Lien expiré dans ${expiresInDays} jour${expiresInDays > 1 ? 's' : ''}`);
  }
  let staleComments = 0;
  let oldestOpenDays: number | null = null;
  for (const c of share.comments ?? []) {
    if (c.resolved) continue;
    const age = (now.getTime() - new Date(c.createdAt).getTime()) / DAY;
    if (!Number.isFinite(age)) continue;
    if (age >= REMINDER_STALE_COMMENT_DAYS) staleComments += 1;
    const days = Math.floor(age);
    if (oldestOpenDays === null || days > oldestOpenDays) oldestOpenDays = days;
  }
  if (staleComments > 0) {
    reasons.push(`${staleComments} commentaire${staleComments > 1 ? 's' : ''} sans réponse depuis ${oldestOpenDays} j`);
  }
  return {
    expiresInDays,
    expiringSoon,
    expired,
    staleComments,
    oldestOpenDays,
    needsReminder: expiringSoon || staleComments > 0,
    reasons
  };
}

export function reminderText(input: {
  projectName: string;
  clientName?: string;
  linkUrl: string;
  state: ReminderState;
}): string {
  const hello = input.clientName?.trim() ? `Bonjour ${input.clientName.trim()},` : 'Bonjour,';
  const parts: string[] = [];
  if (input.state.expired) parts.push(`Le lien de présentation de « ${input.projectName} » a expiré.`);
  else if (input.state.expiringSoon)
    parts.push(
      `Le lien de présentation de « ${input.projectName} » arrive à expiration dans ${input.state.expiresInDays} jour${input.state.expiresInDays && input.state.expiresInDays > 1 ? 's' : ''}.`
    );
  if (input.state.staleComments > 0)
    parts.push(
      `${input.state.staleComments} commentaire${input.state.staleComments > 1 ? 's' : ''} attend${input.state.staleComments > 1 ? 'ent' : ''} encore votre réponse.`
    );
  parts.push(`Vous pouvez reprendre la présentation ici : ${input.linkUrl}`);
  return `${hello}\n\n${parts.join(' ')}\n\nCordialement`;
}

// Historique des votes et tendances par variante.
import type { SpaceVote, SpaceVoteLogEntry } from './types';

/** Ajoute une entrée à l'historique des votes (vote, changement ou retrait). */
export function appendVoteLog(
  log: SpaceVoteLogEntry[] | undefined,
  input: { variantId: string | null; author: string; at: Date | string; action?: SpaceVoteLogEntry['action'] }
): SpaceVoteLogEntry[] {
  const at = typeof input.at === 'string' ? input.at : input.at.toISOString();
  let action = input.action;
  if (!action) {
    if (!input.variantId) action = 'withdraw';
    else {
      const prev = (log ?? []).filter((e) => e.author === input.author && e.action !== 'withdraw').at(-1);
      action = prev && prev.variantId !== input.variantId ? 'change' : 'vote';
    }
  }
  const entry: SpaceVoteLogEntry = {
    variantId: input.variantId ?? '',
    author: input.author,
    at,
    action
  };
  return [...(log ?? []), entry].slice(-200);
}

export interface VoteTrend {
  variantId: string;
  count: number;
  history: Array<{ at: string; count: number; author: string; action: SpaceVoteLogEntry['action'] }>;
}

/** Tendance par variante : évolution du total des voix au fil de l'historique. */
export function voteTrends(
  log: SpaceVoteLogEntry[] | undefined,
  variants: Array<{ id: string }>
): VoteTrend[] {
  const out: VoteTrend[] = variants.map((v) => ({ variantId: v.id, count: 0, history: [] }));
  const current = new Map<string, string>();
  for (const e of [...(log ?? [])].sort((a, b) => a.at.localeCompare(b.at))) {
    const prev = current.get(e.author);
    if (prev) {
      const t = out.find((x) => x.variantId === prev);
      if (t) t.count = Math.max(0, t.count - 1);
    }
    if (e.action === 'withdraw' || !e.variantId) {
      current.delete(e.author);
    } else {
      current.set(e.author, e.variantId);
      const t = out.find((x) => x.variantId === e.variantId);
      if (t) t.count += 1;
    }
    for (const t of out) {
      if (t.history.at(-1)?.at === e.at) {
        t.history[t.history.length - 1] = { at: e.at, count: t.count, author: e.author, action: e.action };
      } else {
        t.history.push({ at: e.at, count: t.count, author: e.author, action: e.action });
      }
    }
  }
  return out;
}

/** Reconstruit l'historique depuis les votes courants si aucun journal n'existe. */
export function voteLogFromVotes(votes: SpaceVote[] | undefined): SpaceVoteLogEntry[] {
  return [...(votes ?? [])]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((v) => ({ variantId: v.variantId, author: v.author, at: v.createdAt, action: 'vote' as const }));
}

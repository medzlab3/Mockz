// ─────────────────────────────────────────────────────────────
//  Journal d'activité du projet : événements locaux + retours
//  du client (commentaires, votes, validations, BAT).
// ─────────────────────────────────────────────────────────────

import type {
  ActivityEvent,
  ActivityKind,
  SpaceBatApproval,
  SpaceComment,
  SpaceValidation,
  SpaceVote
} from './types';

export const ACTIVITY_MAX = 200;

export function makeActivity(
  kind: ActivityKind,
  label: string,
  actor?: string,
  at = new Date().toISOString()
): ActivityEvent {
  return {
    id: `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    at,
    kind,
    label,
    ...(actor ? { actor } : {})
  };
}

/** Ajoute des événements en tête de journal, du plus récent au plus ancien. */
export function appendActivity(
  list: ActivityEvent[] | undefined,
  ...events: ActivityEvent[]
): ActivityEvent[] {
  const merged = [...events, ...(list ?? [])].sort((a, b) => b.at.localeCompare(a.at));
  return merged.slice(0, ACTIVITY_MAX);
}

export interface FeedbackForActivity {
  comments?: SpaceComment[];
  validations?: SpaceValidation[];
  votes?: SpaceVote[];
  bat?: SpaceBatApproval | null;
  variants?: Array<{ id: string; name: string }>;
}

/** Événements déduits des retours stockés dans le partage. */
export function feedbackActivity(input: FeedbackForActivity): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  const variantName = (id: string) =>
    input.variants?.find((v) => v.id === id)?.name ?? 'Variante';
  for (const c of input.comments ?? []) {
    events.push({
      id: `fb-${c.id}`,
      at: c.createdAt,
      kind: c.target.kind === 'panel' ? 'comment' : 'comment',
      label: `${c.target.kind === 'panel' ? 'Commentaire épinglé' : 'Commentaire général'} : ${
        c.text.length > 70 ? `${c.text.slice(0, 70)}…` : c.text
      }${c.variantId ? ` (${variantName(c.variantId)})` : ''}`,
      actor: c.author
    });
    for (const r of c.replies ?? []) {
      events.push({
        id: `fb-${r.id}`,
        at: r.createdAt,
        kind: 'reply',
        label: `Réponse : ${r.text.length > 60 ? `${r.text.slice(0, 60)}…` : r.text}`,
        actor: r.author
      });
    }
  }
  for (const v of input.validations ?? []) {
    events.push({
      id: `fb-val-${v.step}`,
      at: v.validatedAt,
      kind: 'validation',
      label: `Étape validée : ${v.step}`,
      actor: v.author
    });
  }
  for (const v of input.votes ?? []) {
    events.push({
      id: `fb-vote-${v.variantId}-${v.author}`,
      at: v.createdAt,
      kind: 'vote',
      label: `Vote pour ${variantName(v.variantId)}`,
      actor: v.author
    });
  }
  if (input.bat) {
    events.push({
      id: `fb-bat-${input.bat.version}-${input.bat.approvedAt}`,
      at: input.bat.approvedAt,
      kind: 'bat',
      label: `BAT validé · version ${input.bat.version}`,
      actor: input.bat.name
    });
  }
  return events;
}

/** Fusionne journal local et retours client, du plus récent au plus ancien. */
export function mergeActivity(
  local: ActivityEvent[] | undefined,
  feedback?: FeedbackForActivity
): ActivityEvent[] {
  const all = [...(local ?? []), ...feedbackActivity(feedback ?? {})];
  const seen = new Set<string>();
  const unique = all.filter((e) => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });
  return unique.sort((a, b) => b.at.localeCompare(a.at)).slice(0, ACTIVITY_MAX);
}

export function activityKindLabel(kind: ActivityKind): string {
  const labels: Record<ActivityKind, string> = {
    project: 'Projet',
    publish: 'Publication',
    options: 'Lien client',
    comment: 'Commentaire',
    reply: 'Réponse',
    resolve: 'Traitement',
    bat: 'BAT',
    vote: 'Vote',
    validation: 'Validation',
    variant: 'Variante',
    report: 'Récapitulatif',
    qr: 'QR code'
  };
  return labels[kind] ?? 'Activité';
}

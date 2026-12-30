// Tableau de bord multi-projets des retours clients : commentaires, votes, validations, relances, CSV.
import type { SpaceShare } from './types';
import { CLIENT_STEPS } from './shareLink';
import { shareReminderState, type ReminderState } from './reminders';
import { voteTrends, voteLogFromVotes, type VoteTrend } from './voteHistory';

export interface FeedbackShareInput {
  projectId: string;
  projectName: string;
  clientName?: string;
  share: SpaceShare;
}

export interface FeedbackRow {
  projectId: string;
  projectName: string;
  clientName: string;
  shareId: string;
  version: number;
  publishedAt: string;
  comments: SpaceShare['comments'];
  openComments: number;
  votes: NonNullable<SpaceShare['votes']>;
  voteLog: NonNullable<SpaceShare['voteLog']>;
  trends: VoteTrend[];
  validations: NonNullable<SpaceShare['validations']>;
  consent: SpaceShare['consent'];
  variants: Array<{ id: string; name: string }>;
  reminder: ReminderState;
  totalReplies: number;
}

export type FeedbackFilter = 'all' | 'todo' | 'done';

export function buildFeedbackRows(
  inputs: FeedbackShareInput[],
  now: Date = new Date()
): FeedbackRow[] {
  return inputs.map(({ projectId, projectName, clientName, share }) => {
    const comments = share.comments ?? [];
    const variants = (share.variants ?? []).map((v) => ({ id: v.id, name: v.name }));
    const voteLog = share.voteLog && share.voteLog.length > 0 ? share.voteLog : voteLogFromVotes(share.votes);
    return {
      projectId,
      projectName,
      clientName: clientName ?? '',
      shareId: share.shareId,
      version: share.version,
      publishedAt: share.publishedAt,
      comments,
      openComments: comments.filter((c) => !c.resolved).length,
      votes: share.votes ?? [],
      voteLog,
      trends: voteTrends(voteLog, variants),
      validations: share.validations ?? [],
      consent: share.consent ?? null,
      variants,
      reminder: shareReminderState(share, now),
      totalReplies: comments.reduce((n, c) => n + (c.replies?.length ?? 0), 0)
    };
  });
}

export function feedbackCounts(rows: FeedbackRow[]): {
  rows: number;
  openComments: number;
  totalComments: number;
  totalVotes: number;
  totalValidations: number;
  toRemind: number;
} {
  return {
    rows: rows.length,
    openComments: rows.reduce((n, r) => n + r.openComments, 0),
    totalComments: rows.reduce((n, r) => n + r.comments.length, 0),
    totalVotes: rows.reduce((n, r) => n + r.votes.length, 0),
    totalValidations: rows.reduce((n, r) => n + r.validations.length, 0),
    toRemind: rows.filter((r) => r.reminder.needsReminder).length
  };
}

export function filterFeedbackRows(rows: FeedbackRow[], filter: FeedbackFilter): FeedbackRow[] {
  if (filter === 'all') return rows;
  if (filter === 'todo') {
    return rows.filter((r) => r.openComments > 0 || r.reminder.needsReminder);
  }
  return rows.filter((r) => r.openComments === 0 && !r.reminder.needsReminder);
}

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const csvLine = (cells: unknown[]) => cells.map(csvCell).join(';');

export type FeedbackCsvKind = 'comments' | 'votes' | 'validations';

export function buildFeedbackCsv(rows: FeedbackRow[], kind: FeedbackCsvKind): string {
  if (kind === 'comments') {
    const lines = [csvLine(['Projet', 'Client', 'Lien', 'Auteur', 'Date', 'Commentaire', 'Cible', 'Résolu', 'Réponses'])];
    for (const r of rows) {
      for (const c of r.comments) {
        lines.push(
          csvLine([
            r.projectName,
            r.clientName,
            r.shareId,
            c.author,
            c.createdAt,
            c.text,
            c.target.kind === 'panel' ? `Panneau ${c.target.anchor.panelIndex}` : 'Général',
            c.resolved ? 'Oui' : 'Non',
            c.replies?.length ?? 0
          ])
        );
      }
    }
    return lines.join('\r\n');
  }
  if (kind === 'votes') {
    const lines = [csvLine(['Projet', 'Client', 'Lien', 'Auteur', 'Date', 'Variante', 'Action'])];
    for (const r of rows) {
      for (const l of r.voteLog) {
        const name = r.variants.find((v) => v.id === l.variantId)?.name ?? l.variantId;
        lines.push(csvLine([r.projectName, r.clientName, r.shareId, l.author, l.at, name, l.action]));
      }
    }
    return lines.join('\r\n');
  }
  const lines = [
    csvLine([
      'Projet',
      'Client',
      'Lien',
      'Auteur',
      'Date',
      'Étape',
      'Note',
      'Consentement',
      'Consentement daté',
      'Signature'
    ])
  ];
  for (const r of rows) {
    for (const v of r.validations) {
      lines.push(
        csvLine([
          r.projectName,
          r.clientName,
          r.shareId,
          v.author,
          v.validatedAt,
          CLIENT_STEPS.find((s) => s.id === v.step)?.label ?? v.step,
          v.note ?? '',
          v.consentText ?? r.consent?.text ?? '',
          v.consentAt ?? r.consent?.at ?? '',
          v.signatureDataUrl || r.consent?.signatureDataUrl ? 'Oui' : 'Non'
        ])
      );
    }
  }
  return lines.join('\r\n');
}

export function feedbackCsvFilename(
  label: string,
  kind: FeedbackCsvKind,
  iso: string = new Date().toISOString()
): string {
  const day = iso.slice(0, 10);
  const slug =
    label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'mockz';
  return `${slug}-${kind}-${day}.csv`;
}

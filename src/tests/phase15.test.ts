import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildFeedbackCsv,
  buildFeedbackRows,
  feedbackCounts,
  feedbackCsvFilename,
  filterFeedbackRows,
  type FeedbackShareInput
} from '../space/feedbackCenter';
import { reminderText, shareReminderState } from '../space/reminders';
import { appendVoteLog, voteLogFromVotes, voteTrends } from '../space/voteHistory';
import { portalMessages, DEFAULT_CLIENT_MESSAGES } from '../space/clientMessages';
import {
  buildConsent,
  DEFAULT_CONSENT_TEXT,
  formatConsentLine,
  sanitizeSignatureDataUrl
} from '../space/consent';
import { clearShareCache, readShareCache, saveShareCache } from '../space/shareCache';
import { sanitizeShareOptions } from '../space/shareLink';
import { watermarkTextForRole } from '../utils/watermark';
import type { SpaceShare } from '../space/types';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key: (i: number) => Array.from(data.keys())[i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear()
  };
}

const NOW = new Date('2026-12-29T10:00:00.000Z');

function fakeShare(overrides: Partial<SpaceShare> = {}): SpaceShare {
  return {
    shareId: 'abc123abc123abc1',
    projectId: 'spc-1',
    publishedAt: '2026-12-20T10:00:00.000Z',
    version: 2,
    snapshot: {} as never,
    comments: [
      {
        id: 'c1',
        author: 'Awa',
        text: 'Agrandir le "bar"',
        createdAt: '2026-12-25T10:00:00.000Z',
        target: { kind: 'general' },
        resolved: false,
        replies: [{ id: 'r1', author: 'Studio', text: 'Noté', createdAt: '2026-12-26T10:00:00.000Z' }]
      },
      {
        id: 'c2',
        author: 'Kofi',
        text: 'Logo à revoir',
        createdAt: '2026-12-28T10:00:00.000Z',
        target: { kind: 'general' },
        resolved: true
      }
    ],
    batApproval: null,
    options: {
      role: 'guest',
      expiresAt: '2026-12-30T10:00:00.000Z',
      step: 'amenager',
      messages: { fr: { welcome: 'Bonjour' } },
      webhookUrl: null,
      notifyEmail: null,
      watermark: null,
      passwordHash: null
    },
    variants: [
      { id: 'v1', name: 'Variante A', createdAt: '2026-12-20T10:00:00.000Z', snapshot: {} as never },
      { id: 'v2', name: 'Variante B', createdAt: '2026-12-21T10:00:00.000Z', snapshot: {} as never }
    ],
    votes: [
      { variantId: 'v1', author: 'Awa', createdAt: '2026-12-26T10:00:00.000Z' },
      { variantId: 'v2', author: 'Kofi', createdAt: '2026-12-27T10:00:00.000Z' }
    ],
    voteLog: [
      { variantId: 'v1', author: 'Awa', at: '2026-12-26T10:00:00.000Z', action: 'vote' },
      { variantId: 'v1', author: 'Kofi', at: '2026-12-26T12:00:00.000Z', action: 'vote' },
      { variantId: 'v2', author: 'Kofi', at: '2026-12-27T10:00:00.000Z', action: 'change' }
    ],
    validations: [
      {
        step: 'espace',
        author: 'Awa',
        validatedAt: '2026-12-27T10:00:00.000Z',
        note: 'OK',
        consentText: 'Je valide',
        consentAt: '2026-12-27T09:59:00.000Z',
        signatureDataUrl: 'data:image/png;base64,iVBORw0KGgo='
      }
    ],
    consent: {
      text: 'Je valide',
      author: 'Awa',
      at: '2026-12-27T09:59:00.000Z',
      signatureDataUrl: 'data:image/png;base64,iVBORw0KGgo='
    },
    visits: [],
    ...overrides
  };
}

let store: ReturnType<typeof memoryStorage>;
beforeEach(() => {
  store = memoryStorage();
  (globalThis as unknown as { localStorage: unknown }).localStorage = store;
});

describe('tableau de bord multi-projets des retours (15.1)', () => {
  const inputs = (): FeedbackShareInput[] => [
    {
      projectId: 'spc-1',
      projectName: 'Stand Salon',
      clientName: 'Awa',
      share: fakeShare()
    }
  ];

  it('agrège commentaires, votes, validations et consentement', () => {
    const rows = buildFeedbackRows(inputs(), NOW);
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.openComments).toBe(1);
    expect(row.totalReplies).toBe(1);
    expect(row.validations).toHaveLength(1);
    expect(row.consent?.text).toBe('Je valide');
    expect(row.trends).toHaveLength(2);
    const counts = feedbackCounts(rows);
    expect(counts).toMatchObject({
      rows: 1,
      openComments: 1,
      totalComments: 2,
      totalVotes: 2,
      totalValidations: 1
    });
    expect(counts.toRemind).toBe(1);
  });

  it('filtre « à traiter » et « terminés », et produit les CSV', () => {
    const rows = buildFeedbackRows(inputs(), NOW);
    expect(filterFeedbackRows(rows, 'todo')).toHaveLength(1);
    expect(filterFeedbackRows(rows, 'done')).toHaveLength(0);
    const resolved = buildFeedbackRows(
      [
        {
          projectId: 'spc-1',
          projectName: 'Stand Salon',
          clientName: 'Awa',
          share: fakeShare({
            options: { role: 'guest', expiresAt: null },
            comments: [],
            consent: null,
            voteLog: [],
            validations: []
          })
        }
      ],
      NOW
    );
    expect(filterFeedbackRows(resolved, 'done')).toHaveLength(1);
    const commentsCsv = buildFeedbackCsv(rows, 'comments');
    expect(commentsCsv.split('\r\n')[0]).toContain('Projet;Client;Lien;Auteur;Date;Commentaire');
    expect(commentsCsv).toContain('"Agrandir le ""bar"""');
    expect(commentsCsv).toContain('Stand Salon;Awa;abc123abc123abc1;Awa;');
    const votesCsv = buildFeedbackCsv(rows, 'votes');
    expect(votesCsv.split('\r\n')[0]).toContain('Variante;Action');
    expect(votesCsv).toContain('Variante B');
    expect(votesCsv).toContain(';change');
    const valCsv = buildFeedbackCsv(rows, 'validations');
    expect(valCsv.split('\r\n')[0]).toContain('Étape;Note;Consentement;Consentement daté;Signature');
    expect(valCsv).toContain('Espace et entrées');
    expect(valCsv).toContain(';Oui');
    expect(feedbackCsvFilename('Stand Salon 2027', 'comments', '2026-12-29T10:00:00.000Z')).toBe(
      'stand-salon-2027-comments-2026-12-29.csv'
    );
  });
});

describe('relances automatiques (15.2)', () => {
  it('détecte expiration proche et commentaires sans réponse', () => {
    const state = shareReminderState(fakeShare(), NOW);
    expect(state.expiringSoon).toBe(true);
    expect(state.expiresInDays).toBe(1);
    expect(state.staleComments).toBe(1);
    expect(state.needsReminder).toBe(true);
    expect(state.reasons.join(' ')).toContain('expiré dans 1 jour');
    expect(state.reasons.join(' ')).toContain('sans réponse');
    const text = reminderText({
      projectName: 'Stand Salon',
      clientName: 'Awa',
      linkUrl: 'https://mockz.app/?share=abc',
      state
    });
    expect(text).toContain('Bonjour Awa');
    expect(text).toContain('Stand Salon');
    expect(text).toContain('https://mockz.app/?share=abc');
    const late = shareReminderState(fakeShare(), new Date('2027-01-02T10:00:00.000Z'));
    expect(late.expired).toBe(true);
    expect(late.reasons[0]).toBe('Lien expiré');
  });
});

describe('historique des votes et tendances (15.9)', () => {
  it('journalise les changements de vote et calcule les tendances', () => {
    const log = appendVoteLog([], { variantId: 'v1', author: 'Awa', at: NOW });
    expect(log[0].action).toBe('vote');
    const change = appendVoteLog(log, { variantId: 'v2', author: 'Awa', at: new Date(NOW.getTime() + 1000) });
    expect(change[1].action).toBe('change');
    const withdraw = appendVoteLog([...change, { variantId: 'v1', author: 'Kofi', at: NOW.toISOString(), action: 'vote' }], {
      variantId: null,
      author: 'Awa',
      at: new Date(NOW.getTime() + 2000)
    });
    expect(withdraw[3].action).toBe('withdraw');
    const trends = voteTrends(change, [{ id: 'v1' }, { id: 'v2' }]);
    expect(trends.find((t) => t.variantId === 'v1')?.history.at(-1)?.count).toBe(0);
    expect(trends.find((t) => t.variantId === 'v2')?.count).toBe(1);
    expect(voteLogFromVotes(fakeShare().votes)[0].variantId).toBe('v1');
  });
});

describe('consentement, signature et messages (15.3, 15.8)', () => {
  it('nettoie la signature et construit le consentement', () => {
    expect(sanitizeSignatureDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(
      'data:image/png;base64,iVBORw0KGgo='
    );
    expect(sanitizeSignatureDataUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeSignatureDataUrl(`data:image/png;base64,${'A'.repeat(310000)}`)).toBeNull();
    const consent = buildConsent('  ', 'Awa', NOW, 'data:image/png;base64,iVBORw0KGgo=');
    expect(consent.text).toBe(DEFAULT_CONSENT_TEXT);
    expect(consent.author).toBe('Awa');
    expect(formatConsentLine(consent)).toContain('Awa');
    expect(formatConsentLine(consent)).toContain('signature manuscrite');
  });

  it('personnalise les messages du portail et garde les valeurs par défaut', () => {
    expect(portalMessages('fr').welcome).toBe(DEFAULT_CLIENT_MESSAGES.fr.welcome);
    expect(
      portalMessages('fr', { fr: { welcome: 'Bonjour Awa' }, en: { welcome: 'Hello' } }).welcome
    ).toBe('Bonjour Awa');
    expect(portalMessages('en', { en: { welcome: 'Hello Awa' } }).welcome).toBe('Hello Awa');
    expect(portalMessages('de').welcome).toBe(DEFAULT_CLIENT_MESSAGES.fr.welcome);
  });

  it('nettoie les nouvelles options de partage', () => {
    const opts = sanitizeShareOptions({
      role: 'guest',
      step: 'habiller',
      messages: { fr: { welcome: '  Bonjour  ' }, en: { welcome: '' } }
    });
    expect(opts.step).toBe('habiller');
    expect(opts.messages).toEqual({ fr: { welcome: 'Bonjour' } });
    expect(sanitizeShareOptions({ step: 'inconnu' }).step).toBeNull();
  });
});

describe('hors-ligne et filigrane par rôle (15.5, 15.7)', () => {
  it('met en cache et relit le lien client', () => {
    const sh = fakeShare();
    saveShareCache(sh);
    expect(readShareCache(sh.shareId)?.version).toBe(2);
    clearShareCache(sh.shareId);
    expect(readShareCache(sh.shareId)).toBeNull();
  });

  it('adapte le filigrane au rôle', () => {
    expect(watermarkTextForRole('reader', 'Stand Salon')).toBe('Stand Salon · Lecture seule');
    expect(watermarkTextForRole('editor', 'Stand Salon')).toBe('Stand Salon · Copie éditable');
    expect(watermarkTextForRole('guest', 'Stand Salon')).toBe('Stand Salon');
  });
});

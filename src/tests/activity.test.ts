import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_MAX,
  activityKindLabel,
  appendActivity,
  feedbackActivity,
  makeActivity,
  mergeActivity
} from '../space/activity';

describe('journal d’activité (phase 6)', () => {
  it('ajoute en tête, trie par date et plafonne le journal', () => {
    const a = makeActivity('publish', 'Version 1 publiée', undefined, '2026-12-29T10:00:00.000Z');
    const b = makeActivity('options', 'Options enregistrées', undefined, '2026-12-29T11:00:00.000Z');
    const list = appendActivity([a], b);
    expect(list.map((e) => e.kind)).toEqual(['options', 'publish']);
    expect(list[0].id.startsWith('act_')).toBe(true);
    const many = Array.from({ length: ACTIVITY_MAX + 5 }, (_, i) =>
      makeActivity('project', `Événement ${i}`, undefined, new Date(2026, 0, 1, 0, i).toISOString())
    );
    expect(appendActivity(many)).toHaveLength(ACTIVITY_MAX);
  });

  it('déduit les événements des retours client (commentaires, réponses, votes, validations, BAT)', () => {
    const events = feedbackActivity({
      comments: [
        {
          id: 'c1',
          author: 'Awa',
          text: 'Changer le visuel du panneau',
          createdAt: '2026-12-29T10:00:00.000Z',
          target: { kind: 'general' },
          replies: [
            { id: 'r1', author: 'Studio', text: 'C’est noté', createdAt: '2026-12-29T10:05:00.000Z' }
          ]
        }
      ],
      validations: [{ step: 'espace', author: 'Awa', validatedAt: '2026-12-29T10:10:00.000Z' }],
      votes: [{ variantId: 'vb', author: 'Awa', createdAt: '2026-12-29T10:12:00.000Z' }],
      bat: { approved: true, name: 'Awa', approvedAt: '2026-12-29T10:20:00.000Z', version: 2 },
      variants: [{ id: 'vb', name: 'Variante B' }]
    });
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain('comment');
    expect(kinds).toContain('reply');
    expect(kinds).toContain('validation');
    expect(kinds).toContain('vote');
    expect(kinds).toContain('bat');
    const vote = events.find((e) => e.kind === 'vote');
    expect(vote?.label).toContain('Variante B');
    expect(vote?.label).toContain('Vote pour');
  });

  it('fusionne journal local et retours sans doublon, du plus récent au plus ancien', () => {
    const local = [
      makeActivity('publish', 'Version 2 publiée', undefined, '2026-12-29T09:00:00.000Z')
    ];
    const merged = mergeActivity(local, {
      comments: [
        {
          id: 'c1',
          author: 'Awa',
          text: 'Bonjour',
          createdAt: '2026-12-29T10:00:00.000Z',
          target: { kind: 'general' }
        }
      ],
      validations: [{ step: 'habiller', author: 'Awa', validatedAt: '2026-12-29T11:00:00.000Z' }]
    });
    expect(merged[0].kind).toBe('validation');
    expect(merged[merged.length - 1].kind).toBe('publish');
    expect(new Set(merged.map((e) => e.id)).size).toBe(merged.length);
    expect(activityKindLabel('vote')).toBe('Vote');
    expect(activityKindLabel('unknown' as never)).toBe('Activité');
  });
});

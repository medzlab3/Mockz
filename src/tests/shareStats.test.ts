import { describe, expect, it } from 'vitest';
import {
  appendVisit,
  closeVisit,
  createVisit,
  formatLastVisit,
  formatShareDuration,
  MAX_VISITS,
  summarizeVisits
} from '../space/shareStats';

describe('statistiques des liens clients (8.3)', () => {
  it('crée et empile les visites en gardant les plus récentes', () => {
    const v = createVisit(new Date('2026-12-29T10:00:00.000Z'), true);
    expect(v.device).toBe('mobile');
    expect(v.durationSec).toBe(0);
    expect(v.id.startsWith('vis_')).toBe(true);
    let list = appendVisit([], v);
    expect(list).toHaveLength(1);
    const many = Array.from({ length: MAX_VISITS + 10 }, (_, i) =>
      createVisit(new Date(2026, 0, 1, 0, 0, i))
    );
    const capped = many.reduce((acc, item) => appendVisit(acc, item), [] as typeof many);
    expect(capped).toHaveLength(MAX_VISITS);
    expect(capped[capped.length - 1].at).toBe(many[many.length - 1].at);
  });

  it('met à jour la durée d’une visite et résume les statistiques', () => {
    const a = createVisit(new Date('2026-12-29T10:00:00.000Z'));
    const b = createVisit(new Date('2026-12-29T11:00:00.000Z'));
    let visits = appendVisit(appendVisit([], a), b);
    visits = closeVisit(visits, a.id, 42);
    visits = closeVisit(visits, b.id, 198);
    const sum = summarizeVisits(visits);
    expect(sum.count).toBe(2);
    expect(sum.totalSec).toBe(240);
    expect(sum.avgSec).toBe(120);
    expect(sum.lastAt).toBe('2026-12-29T11:00:00.000Z');
    expect(summarizeVisits(undefined)).toEqual({ count: 0, lastAt: null, totalSec: 0, avgSec: 0 });
  });

  it('formate les durées et la dernière ouverture', () => {
    expect(formatShareDuration(0)).toBe('0 s');
    expect(formatShareDuration(45)).toBe('45 s');
    expect(formatShareDuration(60)).toBe('1 min');
    expect(formatShareDuration(135)).toBe('2 min 15 s');
    expect(formatShareDuration(3900)).toBe('1 h 5 min');
    expect(formatLastVisit(null)).toBe('Jamais ouvert');
    expect(formatLastVisit('2026-12-29T10:00:00.000Z')).toContain('2026');
  });
});

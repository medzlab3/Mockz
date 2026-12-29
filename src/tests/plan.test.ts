import { describe, expect, it } from 'vitest';
import {
  activateUnlockCode,
  BILLING_ENABLED,
  canCreateProject,
  defaultEntitlements,
  effectiveEntitlements,
  FREE_LIMITS,
  makeUnlockCode,
  maxImageLongSide,
  PLAN_KEY,
  projectQuotaLabel,
  qualityUnlocked,
  readEntitlements,
  saveEntitlements,
  verifyUnlockCode,
  watermarkFor,
  WATERMARK_TEXT
} from '../utils/plan';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    data
  };
}

describe('offre gratuite et déblocages (8.1, 8.2)', () => {
  it('génère et vérifie des codes Pro et packs', () => {
    const pro = makeUnlockCode('PRO');
    expect(pro).toMatch(/^MZ-PRO-[A-Z0-9]{4}$/);
    expect(verifyUnlockCode(pro)).toMatchObject({ kind: 'pro' });
    const food = makeUnlockCode('FOOD');
    expect(food).toMatch(/^MZ-FOOD-[A-Z0-9]{4}$/);
    expect(verifyUnlockCode(food)).toMatchObject({ kind: 'pack', packId: 'food' });
    expect(verifyUnlockCode(' MZ-food-' + food.slice(-4) + ' ')).toMatchObject({ kind: 'pack', packId: 'food' });
    expect(verifyUnlockCode('MZ-PRO-AAAA')).toBeNull();
    expect(verifyUnlockCode('MZ-INCONNU-ABCD')).toBeNull();
    expect(verifyUnlockCode('n’importe quoi')).toBeNull();
  });

  it('active Pro ou un pack et mémorise les droits', () => {
    const st = memoryStorage();
    expect(readEntitlements(st)).toEqual(defaultEntitlements());
    const r1 = activateUnlockCode(makeUnlockCode('GAMES'), st);
    expect(r1.ok).toBe(true);
    expect(r1.entitlements.packs).toContain('games');
    expect(readEntitlements(st).packs).toEqual(['games']);
    // doublon toléré
    const r2 = activateUnlockCode(makeUnlockCode('GAMES'), st);
    expect(r2.ok).toBe(true);
    expect(r2.entitlements.packs).toEqual(['games']);
    const bad = activateUnlockCode('MZ-PRO-ZZZZ', st);
    expect(bad.ok).toBe(false);
    expect(bad.message).toContain('invalide');
    const pro = activateUnlockCode(makeUnlockCode('PRO'), st);
    expect(pro.entitlements.pro).toBe(true);
    expect(JSON.parse(st.data.get(PLAN_KEY) || '{}').pro).toBe(true);
  });

  it('applique les limites gratuites : 3 projets, images Full HD, filigrane', () => {
    const free = defaultEntitlements();
    expect(FREE_LIMITS.maxProjects).toBe(3);
    expect(canCreateProject(0, free)).toBe(true);
    expect(canCreateProject(2, free)).toBe(true);
    expect(canCreateProject(3, free)).toBe(false);
    const pro = { pro: true, packs: [] };
    expect(canCreateProject(40, pro)).toBe(true);
    expect(maxImageLongSide(free)).toBe(1920);
    expect(maxImageLongSide(pro)).toBe(4096);
    expect(qualityUnlocked(1920, free)).toBe(true);
    expect(qualityUnlocked(2560, free)).toBe(false);
    expect(qualityUnlocked(2560, pro)).toBe(true);
    expect(watermarkFor(free)).toBe(WATERMARK_TEXT);
    expect(watermarkFor(pro)).toBeNull();
    expect(projectQuotaLabel(2, free)).toContain('2 / 3');
    expect(projectQuotaLabel(9, pro)).toContain('illimité');
    saveEntitlements(pro, memoryStorage());
  });

  it('laisse tout ouvert tant que la mise en vente est désactivée', () => {
    expect(BILLING_ENABLED).toBe(false);
    const eff = effectiveEntitlements(memoryStorage());
    expect(eff.pro).toBe(true);
    expect(canCreateProject(99, eff)).toBe(true);
    expect(watermarkFor(eff)).toBeNull();
    expect(qualityUnlocked(3840, eff)).toBe(true);
  });
});

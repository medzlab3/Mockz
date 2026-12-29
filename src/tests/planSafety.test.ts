import { describe, expect, it } from 'vitest';
import { resolveVenue } from '../space/geometry/room';
import { computePlanMetrics } from '../space/geometry/planMetrics';
import {
  recommendedExtinguishers,
  requiredExitWidth,
  runSafetyChecks,
  safetySummary
} from '../space/planSafety';
import { DEFAULT_VENUE, type SafetyMarker } from '../space/types';
import { createFurnitureItem } from '../space/furniture';

const rv24 = () => resolveVenue({ ...DEFAULT_VENUE, shape: 'rect', area: 24, aspect: 1.5 });

const baseMetrics = () => computePlanMetrics({ rv: rv24() });

describe('règles de sécurité (estimations)', () => {
  it('dimensionne les extincteurs et les issues', () => {
    expect(recommendedExtinguishers(80)).toBe(1);
    expect(recommendedExtinguishers(201)).toBe(2);
    expect(recommendedExtinguishers(400)).toBe(2);
    expect(requiredExitWidth(16)).toBe(0.9);
    expect(requiredExitWidth(150)).toBe(1.8);
    expect(requiredExitWidth(250)).toBe(2.7);
  });

  it('signale les extincteurs et le poste de secours manquants', () => {
    const checks = runSafetyChecks({ rv: rv24(), metrics: baseMetrics() });
    const ext = checks.find((c) => c.id === 'extincteurs')!;
    const sec = checks.find((c) => c.id === 'secours')!;
    expect(ext.status).toBe('bad');
    expect(sec.status).toBe('warn');
    expect(safetySummary(checks).ok).toBeGreaterThanOrEqual(3);
  });

  it('passe au vert avec extincteur et poste de secours', () => {
    const safety: SafetyMarker[] = [
      { id: 's1', kind: 'extinguisher', x: 2, z: 1.5 },
      { id: 's2', kind: 'firstaid', x: -2, z: 1.5 }
    ];
    const checks = runSafetyChecks({ rv: rv24(), metrics: baseMetrics(), safety });
    expect(checks.find((c) => c.id === 'extincteurs')!.status).toBe('ok');
    expect(checks.find((c) => c.id === 'secours')!.status).toBe('ok');
  });

  it('signale l’absence d’issue', () => {
    const rv = { ...resolveVenue({ ...DEFAULT_VENUE, shape: 'rect', area: 24, aspect: 1.5 }), doors: [] };
    const metrics = computePlanMetrics({ rv });
    const checks = runSafetyChecks({ rv, metrics });
    expect(checks.find((c) => c.id === 'issues')!.status).toBe('bad');
    expect(checks.find((c) => c.id === 'degagements')!.status).toBe('bad');
    // Une issue de secours repérée suffit pour la capacité (0,90 m requise).
    const withExit = runSafetyChecks({
      rv,
      metrics,
      safety: [{ id: 'e1', kind: 'exit', x: 0, z: 1.5 }]
    });
    expect(withExit.find((c) => c.id === 'issues')!.status).toBe('ok');
  });

  it('passe les contrôles de passage et de dégagement selon les mesures', () => {
    const metrics = baseMetrics();
    const narrow = (meters: number) =>
      runSafetyChecks({
        rv: rv24(),
        metrics: { ...metrics, narrowestGap: { meters, a: 'Banc', b: 'Table' } }
      }).find((c) => c.id === 'passage')!.status;
    expect(narrow(1.1)).toBe('ok');
    expect(narrow(0.7)).toBe('warn');
    expect(narrow(0.4)).toBe('bad');

    const door = (meters: number | null) =>
      runSafetyChecks({
        rv: rv24(),
        metrics: {
          ...metrics,
          doorClearances: [{ label: 'Entrée', meters, nearest: meters === null ? null : 'Banc' }]
        }
      }).find((c) => c.id === 'degagements')!.status;
    expect(door(1.5)).toBe('ok');
    expect(door(1.0)).toBe('warn');
    expect(door(0.5)).toBe('bad');
    expect(door(null)).toBe('ok');
  });

  it('alerte quand l’effectif dépasse la capacité debout', () => {
    const rv = rv24();
    const furniture = Array.from({ length: 20 }, (_, i) =>
      createFurnitureItem('figure', `f${i}`, -2 + (i % 5) * 0.8, -1 + Math.floor(i / 5) * 0.7, 0)
    );
    const metrics = computePlanMetrics({ rv, furniture });
    const checks = runSafetyChecks({ rv, metrics });
    expect(checks.find((c) => c.id === 'effectif')!.status).toBe('warn');
  });
});

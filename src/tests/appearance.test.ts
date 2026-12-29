import { describe, expect, it } from 'vitest';
import {
  APPEAR_DURATION,
  APPEAR_LIFT,
  APPEAR_MAX_DELAY,
  APPEAR_STAGGER,
  APPEAR_START_SCALE,
  appearancePose
} from '../space/scene/appearance';

describe('appearancePose', () => {
  it('part au-dessus et en petit, puis arrive à sa place exacte', () => {
    const start = appearancePose(0, 0);
    expect(start.done).toBe(false);
    expect(start.lift).toBeCloseTo(APPEAR_LIFT, 6);
    expect(start.scale).toBeLessThan(APPEAR_START_SCALE + 0.01);

    const end = appearancePose(APPEAR_DURATION, 0);
    expect(end).toEqual({ scale: 1, lift: 0, done: true });
  });

  it('redescend de façon monotone et rend la main à la fin', () => {
    let previous = APPEAR_LIFT + 1;
    for (let ms = 0; ms < APPEAR_DURATION; ms += 20) {
      const pose = appearancePose(ms, 0);
      expect(pose.done).toBe(false);
      expect(pose.lift).toBeLessThanOrEqual(previous + 1e-9);
      expect(pose.lift).toBeGreaterThanOrEqual(0);
      expect(pose.scale).toBeGreaterThan(0);
      previous = pose.lift;
    }
    expect(appearancePose(APPEAR_DURATION + 1, 0).done).toBe(true);
  });

  it('dépasse légèrement la taille finale avant de se poser', () => {
    let peak = 0;
    for (let ms = 0; ms <= APPEAR_DURATION; ms += 10) {
      peak = Math.max(peak, appearancePose(ms, 0).scale);
    }
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1.05);
  });

  it('décale les objets d’un même lot, sans dépasser le plafond', () => {
    const first = appearancePose(60, 0);
    const second = appearancePose(60, 1);
    expect(first.scale).toBeGreaterThan(second.scale);
    const capped = appearancePose(APPEAR_MAX_DELAY - 1, 400);
    expect(capped.lift).toBeCloseTo(APPEAR_LIFT, 6);
    expect(appearancePose(APPEAR_MAX_DELAY + APPEAR_DURATION, 400).done).toBe(true);
    expect(APPEAR_MAX_DELAY).toBeLessThanOrEqual(APPEAR_STAGGER * 20);
  });
});

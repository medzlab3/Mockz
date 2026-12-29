import { describe, expect, it } from 'vitest';
import {
  calibrateBackground,
  createPlanBackground,
  fitBackgroundToBounds
} from '../space/planBackground';
import type { PlanBackground } from '../space/types';

const bounds = { minX: -3, maxX: 3, minZ: -2, maxZ: 2 };

const bg: PlanBackground = {
  dataUrl: 'data:image/png;base64,AAAA',
  name: 'plan.png',
  x: 0,
  z: 0,
  width: 6,
  height: 4,
  rotation: 0,
  opacity: 0.55,
  visible: true
};

describe('fond de plan (image calée)', () => {
  it('place l’image centrée à la plus grande taille qui tient dans l’espace', () => {
    const fit = fitBackgroundToBounds(1600, 1200, bounds);
    // 6 × 0,94 = 5,64 ; (4 × 0,94) / 0,75 = 5,013 → largeur 5,01, hauteur 3,76.
    expect(fit.width).toBeCloseTo(5.01, 2);
    expect(fit.height).toBeCloseTo(3.76, 2);
    expect(fit.x).toBe(0);
    expect(fit.z).toBe(0);
  });

  it('respecte le centre demandé', () => {
    const fit = fitBackgroundToBounds(800, 800, bounds, { x: 1.5, z: -0.5 });
    expect(fit.x).toBe(1.5);
    expect(fit.z).toBe(-0.5);
    expect(fit.width).toBeCloseTo(fit.height, 4);
    expect(fit.width).toBeLessThanOrEqual(4 * 0.94 + 0.01);
  });

  it('cale l’image par deux points en gardant A fixe', () => {
    const a = { x: -1, z: 0 };
    const b = { x: 1, z: 0 };
    const res = calibrateBackground(bg, a, b, 4);
    expect(res?.ratio).toBeCloseTo(2, 6);
    expect(res?.bg.width).toBeCloseTo(12, 4);
    expect(res?.bg.height).toBeCloseTo(8, 4);
    // A reste au même endroit, le centre s'éloigne d'autant que l'échelle.
    expect(res?.bg.x).toBeCloseTo(1, 4);
    expect(res?.bg.z).toBeCloseTo(0, 4);
  });

  it('refuse les calages impossibles', () => {
    expect(calibrateBackground(bg, { x: 1, z: 1 }, { x: 1, z: 1 }, 2)).toBeNull();
    expect(calibrateBackground(bg, { x: 0, z: 0 }, { x: 1, z: 0 }, 0.01)).toBeNull();
    expect(calibrateBackground(bg, { x: 0, z: 0 }, { x: 1, z: 0 }, 500)).toBeNull();
  });

  it('crée un fond de plan visible avec une opacité douce', () => {
    const created = createPlanBackground('data:image/jpeg;base64,AAAA', 'plan.jpg', 1000, 500, bounds);
    expect(created).toMatchObject({ name: 'plan.jpg', rotation: 0, opacity: 0.55, visible: true });
    expect(created.width / created.height).toBeCloseTo(2, 3);
  });
});

import { describe, expect, it } from 'vitest';
import { createDefaultSpaceProject, AnnexSpace } from '../space/types';
import { createFurnitureItem } from '../space/furniture';
import {
  createImmersionPlan,
  getImmersionPoseAt,
  IMMERSION_TOTAL_SECONDS
} from '../space/geometry/immersion';
import { getRoomBounds } from '../space/geometry/room';
import { resolveVenue } from '../space/geometry/room';

const project = createDefaultSpaceProject('spc-immersion');
const venue = {
  ...project.venue,
  area: 60,
  aspect: 1.5,
  wallHeight: 2.6
};

describe('vue immersion basse (≈ 1,9 m)', () => {
  it('vole à environ 1,9 m dans l’espace et boucle proprement', () => {
    const plan = createImmersionPlan(venue, [], 'main', [], []);
    expect(plan.height).toBeCloseTo(1.9, 2);
    expect(plan.height).toBeLessThanOrEqual(2);
    expect(plan.totalSeconds).toBe(IMMERSION_TOTAL_SECONDS);
    expect(plan.totalLength).toBeGreaterThan(4);
    const a = getImmersionPoseAt(plan, 0);
    const b = getImmersionPoseAt(plan, plan.totalSeconds);
    expect(Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2])).toBeLessThan(
      0.05
    );
    const rv = resolveVenue(venue);
    const bounds = getRoomBounds(rv);
    for (let t = 0; t < plan.totalSeconds; t += 0.5) {
      const pose = getImmersionPoseAt(plan, t);
      expect(pose.position[0]).toBeGreaterThanOrEqual(bounds.minX - 0.05);
      expect(pose.position[0]).toBeLessThanOrEqual(bounds.maxX + 0.05);
      expect(pose.position[2]).toBeGreaterThanOrEqual(bounds.minZ - 0.05);
      expect(pose.position[2]).toBeLessThanOrEqual(bounds.maxZ + 0.05);
      expect(pose.position[1]).toBeCloseTo(plan.height, 4);
    }
  });

  it('passe entre les éléments : contourne un élément haut placé au centre', () => {
    const obstacle = {
      ...createFurnitureItem('shelf', 'shelf-1', 0, 0),
      width: 0.9,
      depth: 0.9,
      height: 2.4
    };
    const plan = createImmersionPlan(venue, [], 'main', [obstacle], []);
    const rv = resolveVenue(venue);
    const bounds = getRoomBounds(rv);
    let minDist = Infinity;
    for (const sample of plan.samples) {
      if (sample.x < bounds.minX || sample.x > bounds.maxX) continue;
      if (sample.z < bounds.minZ || sample.z > bounds.maxZ) continue;
      const dx = Math.max(0, Math.abs(sample.x - obstacle.x) - obstacle.width / 2);
      const dz = Math.max(0, Math.abs(sample.z - obstacle.z) - obstacle.depth / 2);
      minDist = Math.min(minDist, Math.hypot(dx, dz));
    }
    // Le chemin garde une marge réelle autour de l'élément (ne le traverse pas).
    expect(minDist).toBeGreaterThan(0.12);
    // Le trajet passe par les deux côtés ou au moins évite le centre obstrué.
    const samples = plan.samples.filter(
      (s) => s.x > bounds.minX && s.x < bounds.maxX && s.z > bounds.minZ && s.z < bounds.maxZ
    );
    expect(samples.length).toBeGreaterThan(10);
  });

  it('se centre sur l’espace sélectionné (annexe) et reste dedans', () => {
    const annex: AnnexSpace = {
      id: 'anx-2',
      name: 'Espace prière',
      shape: 'circle',
      area: 16,
      wallHeight: 0.6,
      x: 12,
      z: 3,
      floor: 'concrete',
      walls: 'white'
    };
    const plan = createImmersionPlan(venue, [annex], annex.id, [], []);
    const poses = [0, 4, 9, 14].map((t) => getImmersionPoseAt(plan, t));
    for (const pose of poses) {
      expect(Math.hypot(pose.position[0] - 12, pose.position[2] - 3)).toBeLessThan(6);
    }
    // Murs bas : on ne monte pas au-dessus de 2 m et on reste au-dessus du sol.
    expect(plan.height).toBeGreaterThanOrEqual(0.9);
    expect(plan.height).toBeLessThanOrEqual(2);
  });
});

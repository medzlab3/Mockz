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

  it('réglages utilisateur : hauteur, durée, marge et sens du parcours', () => {
    const base = createImmersionPlan(venue, [], 'main', [], []);
    const high = createImmersionPlan(venue, [], 'main', [], [], { height: 3.2 });
    expect(high.height).toBeCloseTo(3.2, 3);
    expect(high.targetHeight).toBeCloseTo(1.05, 3);
    const short = createImmersionPlan(venue, [], 'main', [], [], { duration: 9 });
    expect(short.totalSeconds).toBe(9);
    expect(short.totalLength).toBeCloseTo(base.totalLength, 2);
    const rev = createImmersionPlan(venue, [], 'main', [], [], { reverse: true });
    expect(rev.reverse).toBe(true);
    const fwdPose = getImmersionPoseAt(base, 4);
    const revPose = getImmersionPoseAt(rev, rev.totalSeconds - 4);
    expect(revPose.position[0]).toBeCloseTo(fwdPose.position[0], 2);
    expect(revPose.position[2]).toBeCloseTo(fwdPose.position[2], 2);
    // Le regard pointe dans le sens inverse du parcours.
    const revAt0 = getImmersionPoseAt(rev, 0);
    const revAtHalf = getImmersionPoseAt(rev, rev.totalSeconds / 2);
    expect(
      Math.hypot(revAt0.position[0] - revAtHalf.position[0], revAt0.position[2] - revAtHalf.position[2])
    ).toBeGreaterThan(1);
    // Grande marge : le chemin reste loin de l'élément central.
    const obstacle = {
      ...createFurnitureItem('shelf', 'shelf-1', 0, 0),
      width: 0.9,
      depth: 0.9,
      height: 2.4
    };
    const wide = createImmersionPlan(venue, [], 'main', [obstacle], [], { clearance: 0.8 });
    let minDist = Infinity;
    for (const s of wide.samples) {
      const dx = Math.max(0, Math.abs(s.x - obstacle.x) - obstacle.width / 2);
      const dz = Math.max(0, Math.abs(s.z - obstacle.z) - obstacle.depth / 2);
      minDist = Math.min(minDist, Math.hypot(dx, dz));
    }
    expect(minDist).toBeGreaterThan(0.5);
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

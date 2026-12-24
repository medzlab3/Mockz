import { describe, expect, it } from 'vitest';
import {
  createDronePlanFromInput,
  createSceneDronePlan,
  DRONE_TOTAL_SECONDS,
  getDronePhaseAt,
  getDronePoseAt
} from '../space/geometry/drone';
import { createDefaultSpaceProject, AnnexSpace } from '../space/types';

const plan = createDronePlanFromInput({
  centerX: 0,
  centerZ: 0,
  halfX: 4,
  halfZ: 3,
  wallHeight: 2.6,
  outward: [0, -1]
});

const PHASE = (id: string) => {
  const p = plan.phases.find((x) => x.id === id);
  if (!p) throw new Error(`phase ${id} introuvable`);
  return p;
};

const dist = (a: [number, number, number], b: [number, number, number]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('vue drone cinématique', () => {
  it('enchaîne des phases contiguës sur environ 30 s', () => {
    expect(DRONE_TOTAL_SECONDS).toBeCloseTo(30.5, 6);
    expect(plan.totalSeconds).toBeCloseTo(DRONE_TOTAL_SECONDS, 6);
    expect(plan.phases[0].start).toBe(0);
    for (let i = 1; i < plan.phases.length; i += 1) {
      expect(plan.phases[i].start).toBeCloseTo(plan.phases[i - 1].end, 6);
    }
    expect(plan.phases[plan.phases.length - 1].end).toBeCloseTo(plan.totalSeconds, 6);
  });

  it('reste toujours en l’air au-dessus des murs', () => {
    for (let t = 0; t < plan.totalSeconds; t += 0.2) {
      const pose = getDronePoseAt(plan, t);
      expect(pose.position[1]).toBeGreaterThan(plan.wallHeight + 0.5);
    }
  });

  it('fait un tour complet de 360° autour du centre et revient au point de départ', () => {
    const start = getDronePoseAt(plan, 0);
    const end = getDronePoseAt(plan, PHASE('orbit').end);
    expect(dist(start.position, end.position)).toBeLessThan(1e-6);
    // Point de départ devant l'entrée : côté extérieur de la porte (outward = -Z).
    expect(start.position[2]).toBeLessThan(-plan.orbitR * 0.9);
    // Un demi-tour se retrouve à l'opposé du centre.
    const half = getDronePoseAt(plan, PHASE('orbit').end / 2);
    expect(half.position[2]).toBeGreaterThan(plan.orbitR * 0.9);
    expect(Math.abs(half.position[0])).toBeLessThan(0.3);
  });

  it('traverse de l’entrée vers le fond en restant en l’air', () => {
    const entrance = PHASE('entrance');
    const poseAt = (time: number) => {
      const pose = getDronePoseAt(plan, time);
      const x = pose.position[0] - plan.centerX;
      const z = pose.position[2] - plan.centerZ;
      return {
        ...pose,
        along: x * plan.inward[0] + z * plan.inward[1],
        lateral: x * plan.right[0] + z * plan.right[1]
      };
    };
    const start = poseAt(entrance.start);
    const end = poseAt(entrance.end - 1e-3);
    // On part côté entrée (projection négative sur inward) vers le fond (positive).
    expect(start.along).toBeLessThan(-5);
    expect(end.along).toBeGreaterThan(2);
    expect(end.position[1]).toBeGreaterThan(plan.wallHeight + 0.5);
    // Le regard reste devant la caméra, vers le fond.
    const targetAlong =
      (end.target[0] - plan.centerX) * plan.inward[0] +
      (end.target[2] - plan.centerZ) * plan.inward[1];
    expect(targetAlong).toBeGreaterThan(end.along);
  });

  it('fait un travelling latéral le long du côté sans survoler l’emprise', () => {
    const side = PHASE('side');
    const poseAt = (time: number) => {
      const pose = getDronePoseAt(plan, time);
      const project = (pt: [number, number, number]) => ({
        x: pt[0] - plan.centerX,
        z: pt[2] - plan.centerZ
      });
      const pos = project(pose.position);
      const tgt = project(pose.target);
      return {
        ...pose,
        lateral: pos.x * plan.right[0] + pos.z * plan.right[1],
        along: pos.x * plan.inward[0] + pos.z * plan.inward[1],
        targetLateral: tgt.x * plan.right[0] + tgt.z * plan.right[1],
        targetAlong: tgt.x * plan.inward[0] + tgt.z * plan.inward[1]
      };
    };
    const start = poseAt(side.start);
    const end = poseAt(side.end - 1e-3);
    // La caméra reste en retrait sur le côté droit et avance du devant au fond.
    expect(start.lateral).toBeGreaterThan(4.5);
    expect(end.lateral).toBeGreaterThan(4.5);
    expect(end.along).toBeGreaterThan(start.along + 4);
    expect(start.position[1]).toBeGreaterThan(plan.wallHeight + 0.5);
    expect(end.position[1]).toBeGreaterThan(plan.wallHeight + 0.5);
    // Le regard reste vers le centre, jamais à la verticale ni dans le vide.
    for (let t = side.start + 0.1; t < side.end - 0.1; t += 0.25) {
      const p = poseAt(t);
      expect(Math.abs(p.targetLateral)).toBeLessThan(0.1);
      expect(Math.abs(p.targetAlong)).toBeLessThan(0.1);
      expect(Math.hypot(p.lateral, p.along)).toBeGreaterThan(4.6);
    }
  });

  it('raccorde les phases sans saut de caméra', () => {
    for (let i = 1; i < plan.phases.length; i += 1) {
      const before = getDronePoseAt(plan, plan.phases[i].start - 1e-4);
      const after = getDronePoseAt(plan, plan.phases[i].start + 1e-4);
      expect(dist(before.position, after.position)).toBeLessThan(0.2);
      expect(dist(before.target, after.target)).toBeLessThan(0.2);
    }
    const beforeLoop = getDronePoseAt(plan, plan.totalSeconds - 1e-4);
    const afterLoop = getDronePoseAt(plan, 0.0001);
    expect(dist(beforeLoop.position, afterLoop.position)).toBeLessThan(0.2);
  });

  it('expose les libellés de phase et boucle proprement', () => {
    expect(getDronePhaseAt(plan, 0).label).toBe('Orbite 360°');
    expect(getDronePhaseAt(plan, PHASE('entrance').start + 0.1).id).toBe('entrance');
    expect(getDronePhaseAt(plan, PHASE('side').start + 0.1).id).toBe('side');
    expect(getDronePhaseAt(plan, PHASE('hero').start + 0.1).id).toBe('hero');
    const t0 = getDronePoseAt(plan, 0);
    const tLoop = getDronePoseAt(plan, plan.totalSeconds);
    expect(dist(t0.position, tLoop.position)).toBeLessThan(1e-6);
  });

  it('centre le vol sur l’espace sélectionné et jamais sur l’union des espaces', () => {
    const project = createDefaultSpaceProject('spc-drone');
    const annex: AnnexSpace = {
      id: 'anx-priere',
      name: 'Espace prière',
      shape: 'circle',
      area: 8,
      wallHeight: 0.6,
      x: 14,
      z: -2,
      floor: 'concrete',
      walls: 'white'
    };
    const mainPlan = createSceneDronePlan(project.venue, [annex]);
    const annexPlan = createSceneDronePlan(project.venue, [annex], annex.id);
    expect(Math.abs(mainPlan.centerX)).toBeLessThan(0.2);
    expect(annexPlan.centerX).toBeCloseTo(14, 3);
    expect(annexPlan.centerZ).toBeCloseTo(-2, 3);
    expect(annexPlan.wallHeight).toBeCloseTo(0.6, 3);
    // Le rayon de l'annexe est bien plus petit que celui de la pièce principale.
    expect(annexPlan.orbitR).toBeLessThan(mainPlan.orbitR * 0.8);
    const pose = getDronePoseAt(annexPlan, 0);
    expect(Math.hypot(pose.position[0] - 14, pose.position[2] + 2)).toBeCloseTo(
      annexPlan.orbitR,
      1
    );
  });

  it('réglages utilisateur : élévation, distance et durée du vol', () => {
    const base = createDronePlanFromInput({
      centerX: 0,
      centerZ: 0,
      halfX: 3,
      halfZ: 2,
      wallHeight: 2.6,
      outward: [0, 1]
    });
    const raised = createDronePlanFromInput({
      centerX: 0,
      centerZ: 0,
      halfX: 3,
      halfZ: 2,
      wallHeight: 2.6,
      outward: [0, 1],
      altitudeOffset: 4
    });
    expect(raised.altitude).toBeGreaterThan(base.altitude + 3);
    const near = createDronePlanFromInput({
      centerX: 0,
      centerZ: 0,
      halfX: 3,
      halfZ: 2,
      wallHeight: 2.6,
      outward: [0, 1],
      distanceFactor: 0.6
    });
    expect(near.orbitR).toBeLessThan(base.orbitR * 0.65);
    const short = createDronePlanFromInput({
      centerX: 0,
      centerZ: 0,
      halfX: 3,
      halfZ: 2,
      wallHeight: 2.6,
      outward: [0, 1],
      duration: 15
    });
    expect(short.totalSeconds).toBeCloseTo(15, 2);
    expect(base.totalSeconds).toBeCloseTo(DRONE_TOTAL_SECONDS, 2);
    // La hauteur reste toujours au-dessus des murs même avec un décalage négatif.
    const low = createDronePlanFromInput({
      centerX: 0,
      centerZ: 0,
      halfX: 3,
      halfZ: 2,
      wallHeight: 2.6,
      outward: [0, 1],
      altitudeOffset: -10
    });
    expect(low.altitude).toBeGreaterThan(2.6);
  });

  it('s’adapte aux très grands espaces et aux murs hauts', () => {
    const hall = createDronePlanFromInput({
      centerX: 12,
      centerZ: -4,
      halfX: 20,
      halfZ: 12,
      wallHeight: 9,
      outward: [1, 0]
    });
    expect(hall.altitude).toBeGreaterThan(9 + 1);
    expect(hall.orbitR).toBeGreaterThan(40);
    for (const t of [0, 5, 10, 16, 22, 28]) {
      const p = getDronePoseAt(hall, t);
      expect(p.position[1]).toBeGreaterThan(9.5);
    }
  });
});

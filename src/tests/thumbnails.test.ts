import { describe, expect, it } from 'vitest';
import { createDefaultSpaceProject, SpaceShape, SpaceProject } from '../space/types';
import { resolveVenue } from '../space/geometry/room';
import {
  THUMB_ASPECT,
  THUMB_FOV,
  THUMB_HEIGHT,
  THUMB_WIDTH,
  computeSpacePreviewPose,
  spacePreviewBounds
} from '../thumbnails/spacePose';

function projectWith(patch: Partial<SpaceProject>): SpaceProject {
  return { ...createDefaultSpaceProject('spc-thumb'), ...patch };
}

const SHAPES: SpaceShape[] = ['rect', 'square', 'circle', 'polygon'];

/** Projette un point monde dans le repère caméra (x, y normalisés, profondeur). */
function projectPoint(
  pose: { position: [number, number, number]; target: [number, number, number] },
  point: [number, number, number],
  aspect: number,
  fovDeg: number
): { x: number; y: number; depth: number } {
  const f = norm([
    pose.target[0] - pose.position[0],
    pose.target[1] - pose.position[1],
    pose.target[2] - pose.position[2]
  ]);
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const v = [
    point[0] - pose.position[0],
    point[1] - pose.position[1],
    point[2] - pose.position[2]
  ];
  const depth = dot(v, f);
  const tanV = Math.tan((fovDeg * Math.PI) / 360);
  const tanH = tanV * aspect;
  return { x: dot(v, r) / (depth * tanH), y: dot(v, u) / (depth * tanV), depth };
}

function dot(a: number[], b: number[]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a: number[], b: number[]): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}
function norm(a: number[]): [number, number, number] {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
}

describe('computeSpacePreviewPose', () => {
  it('donne une pose finie pour toutes les formes de pièce', () => {
    for (const shape of SHAPES) {
      const base = createDefaultSpaceProject('spc-thumb');
      const project = projectWith({
        venue: {
          ...base.venue,
          shape,
          doors: base.venue.doors.map((d) => ({
            ...d,
            wall: shape === 'circle' ? 'circle' : 's'
          })),
          ...(shape === 'polygon' ? { polygonSides: 5 } : {})
        }
      });
      const pose = computeSpacePreviewPose(project);
      for (const n of [...pose.position, ...pose.target]) {
        expect(Number.isFinite(n)).toBe(true);
      }
      expect(pose.position[1]).toBeGreaterThan(pose.target[1]);
    }
  });

  it('surplombe les murs pour voir l’intérieur', () => {
    const project = projectWith({});
    const rv = resolveVenue(project.venue);
    const pose = computeSpacePreviewPose(project);
    expect(pose.position[1]).toBeGreaterThan(rv.wallHeight);
  });

  it('cadre les huit coins de la scène dans le format large des cartes', () => {
    for (const shape of SHAPES) {
      const base = createDefaultSpaceProject('spc-thumb');
      const project = projectWith({
        venue: {
          ...base.venue,
          shape,
          doors: base.venue.doors.map((d) => ({
            ...d,
            wall: shape === 'circle' ? 'circle' : 's'
          })),
          ...(shape === 'polygon' ? { polygonSides: 6 } : {})
        },
        annexes: [
          {
            id: 'anx-1',
            name: 'Annexe',
            shape: 'rect',
            area: 12,
            aspect: 1.5,
            wallHeight: 2.4,
            x: 7,
            z: -1,
            floor: 'concrete',
            walls: 'white'
          }
        ]
      });
      const pose = computeSpacePreviewPose(project);
      const box = spacePreviewBounds(project);
      for (const x of [box.minX, box.maxX]) {
        for (const y of [box.minY, box.maxY]) {
          for (const z of [box.minZ, box.maxZ]) {
            const p = projectPoint(pose, [x, y, z], THUMB_ASPECT, THUMB_FOV);
            expect(p.depth).toBeGreaterThan(0);
            expect(Math.abs(p.x)).toBeLessThan(0.9);
            expect(Math.abs(p.y)).toBeLessThan(0.9);
          }
        }
      }
    }
  });

  it('remplit le cadre : la scène occupe l’essentiel de la hauteur', () => {
    const project = projectWith({});
    const pose = computeSpacePreviewPose(project);
    const box = spacePreviewBounds(project);
    let tallest = 0;
    let widest = 0;
    for (const x of [box.minX, box.maxX]) {
      for (const y of [box.minY, box.maxY]) {
        for (const z of [box.minZ, box.maxZ]) {
          const p = projectPoint(pose, [x, y, z], THUMB_ASPECT, THUMB_FOV);
          tallest = Math.max(tallest, Math.abs(p.y));
          widest = Math.max(widest, Math.abs(p.x));
        }
      }
    }
    expect(tallest).toBeGreaterThan(0.75);
    expect(widest).toBeGreaterThan(0.35);
  });

  it('centre la scène sur les annexes', () => {
    const base = createDefaultSpaceProject('spc-thumb');
    const withAnnex = projectWith({
      annexes: [
        {
          id: 'anx-1',
          name: 'Annexe',
          shape: 'rect',
          area: 12,
          aspect: 1.5,
          wallHeight: 2.4,
          x: 8,
          z: 0,
          floor: 'concrete',
          walls: 'white'
        }
      ]
    });
    const without = computeSpacePreviewPose(base);
    const withAnnexPose = computeSpacePreviewPose(withAnnex);
    expect(without.target[0]).toBeCloseTo(0, 5);
    expect(withAnnexPose.target[0]).toBeGreaterThan(0);
    for (const n of [...withAnnexPose.position, ...withAnnexPose.target]) {
      expect(Number.isFinite(n)).toBe(true);
    }
  });

  it('garde le format large des cartes', () => {
    expect(THUMB_WIDTH).toBeGreaterThan(THUMB_HEIGHT);
    expect(THUMB_ASPECT).toBeCloseTo(THUMB_WIDTH / THUMB_HEIGHT, 6);
  });
});

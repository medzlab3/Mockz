import { describe, expect, it } from 'vitest';
import { DEFAULT_DOOR, DEFAULT_VENUE, VenueSpec, Waypoint } from '../space/types';
import { resolveVenue } from '../space/geometry/room';
import { autoFillRun } from '../space/geometry/panels';
import {
  buildTourPath,
  buildTourTimeline,
  evaluateTourPoseAt,
  evaluateTourTimeline,
  getPanelCenter,
  getTourExteriorMargin,
  pathPointAt,
  prepareTourPlayerData
} from '../space/geometry/tourMath';

function wp(
  id: string,
  x: number,
  z: number,
  pauseMs = 0,
  target: Waypoint['target'] = { kind: 'auto' }
): Waypoint {
  return { id, x, z, pauseMs, label: '', target };
}

const square16: VenueSpec = {
  ...DEFAULT_VENUE,
  shape: 'square',
  area: 16,
  aspect: 1,
  doors: [{ ...DEFAULT_DOOR, wall: 'n', offset: 0.5 }]
};

describe('buildTourPath', () => {
  it('passe par tous les points et mesure la longueur', () => {
    const path = buildTourPath([{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 4, z: 0 }], 24);
    expect(path.points[0]).toMatchObject({ x: 0, z: 0, s: 0 });
    const last = path.points[path.points.length - 1];
    expect(last.x).toBeCloseTo(4, 4);
    expect(last.z).toBeCloseTo(0, 4);
    expect(path.total).toBeCloseTo(4, 2);
    expect(path.segmentStarts).toHaveLength(3);
    expect(path.segmentStarts[1]).toBeCloseTo(2, 2);
    expect(path.segmentStarts[2]).toBeCloseTo(path.total, 5);
  });

  it('interpole position et tangente le long du chemin', () => {
    const path = buildTourPath([{ x: 0, z: 0 }, { x: 2, z: 0 }], 16);
    const mid = pathPointAt(path, path.total / 2);
    expect(mid.x).toBeCloseTo(1, 2);
    expect(mid.z).toBeCloseTo(0, 3);
    expect(mid.tx).toBeCloseTo(1, 3);
    const end = pathPointAt(path, 999);
    expect(end.x).toBeCloseTo(2, 4);
  });

  it('un seul point : chemin de longueur nulle', () => {
    const path = buildTourPath([{ x: 1, z: 2 }]);
    expect(path.total).toBe(0);
    expect(path.segmentStarts).toEqual([0]);
    expect(path.segmentLengths).toEqual([]);
  });
});

describe('buildTourTimeline & évaluation', () => {
  const wps = [wp('a', 0, 0, 1000), wp('b', 2, 0, 0), wp('c', 4, 0, 500)];
  const path = buildTourPath(wps, 16);
  const timeline = buildTourTimeline(wps, path, 1.2);

  it('respecte la vitesse, le minimum de 1,2 s et les pauses', () => {
    const segDur = Math.max(1.2, path.segmentLengths[0] / 1.2);
    expect(segDur).toBeCloseTo(2 / 1.2, 2);
    expect(timeline.travelDurations[0]).toBeCloseTo(segDur, 3);
    expect(timeline.travelDurations[1]).toBeCloseTo(segDur, 3);
    expect(timeline.steps[0].kind).toBe('dwell');
    expect(timeline.steps[0].duration).toBeCloseTo(1, 6);
    expect(timeline.arrivalTimes[0]).toBe(0);
    expect(timeline.arrivalTimes[1]).toBeCloseTo(1 + segDur, 3);
    expect(timeline.arrivalTimes[2]).toBeCloseTo(1 + segDur * 2, 3);
    expect(timeline.total).toBeCloseTo(1 + segDur * 2 + 0.5, 3);
  });

  it('progresse linéairement pendant un trajet (vitesse constante)', () => {
    const segDur = timeline.travelDurations[0];
    const midT = 1 + segDur / 2;
    const ev = evaluateTourTimeline(timeline, midT);
    expect(ev.phase).toBe('travel');
    expect(ev.waypointIndex).toBe(0);
    expect(ev.distance).toBeCloseTo(path.segmentLengths[0] / 2, 1);
    const quarter = evaluateTourTimeline(timeline, 1 + segDur / 4);
    expect(quarter.distance).toBeCloseTo(path.segmentLengths[0] / 4, 1);
  });

  it('reste sur place pendant une pause', () => {
    const ev = evaluateTourTimeline(timeline, 0.5);
    expect(ev.phase).toBe('dwell');
    expect(ev.waypointIndex).toBe(0);
    expect(ev.distance).toBe(0);
    // arrivée sur le point B (sans pause) : on est bien au point 1
    const atB = evaluateTourTimeline(timeline, timeline.arrivalTimes[1]);
    expect(atB.waypointIndex).toBe(1);
    expect(atB.phase).not.toBe('done');
  });

  it('termine sur le dernier point', () => {
    const done = evaluateTourTimeline(timeline, timeline.total + 1);
    expect(done.phase).toBe('done');
    expect(done.waypointIndex).toBe(2);
    expect(done.overall).toBe(1);
  });

  it('un trajet très court dure au moins 1,2 s', () => {
    const near = [wp('a', 0, 0, 0), wp('b', 0.2, 0, 0)];
    const nearPath = buildTourPath(near, 12);
    const tl = buildTourTimeline(near, nearPath, 5);
    expect(tl.travelDurations[0]).toBe(1.2);
  });
});

describe('prepareTourPlayerData', () => {
  it('renvoie null sans point', () => {
    const rv = resolveVenue(square16);
    expect(prepareTourPlayerData([], rv, [], [], 1.6, 1.2)).toBeNull();
  });

  it('borne les points à la marge extérieure du parcours', () => {
    const rv = resolveVenue(square16);
    const data = prepareTourPlayerData([wp('a', 50, 50, 0)], rv, [], [], 1.6, 1.2);
    expect(data).not.toBeNull();
    const ext = getTourExteriorMargin(rv);
    expect(Math.abs(data!.waypoints[0].x)).toBeLessThanOrEqual(rv.width / 2 + ext);
    expect(Math.abs(data!.waypoints[0].z)).toBeLessThanOrEqual(rv.depth / 2 + ext);
    expect(data!.eyeHeight).toBe(1.6);
    expect(data!.labels[0]).toBe('Point 1');
  });

  it('résout le regard vers un panneau et utilise les libellés', () => {
    const rv = resolveVenue(square16);
    const run = autoFillRun(rv, 's', { count: 2, gap: 0.01, margin: 0.1 });
    const panel = run.panels[0];
    const waypoints = [wp('a', 0, 0, 500, { kind: 'panel', id: panel.id })];
    waypoints[0].label = 'Accueil';
    const data = prepareTourPlayerData(waypoints, rv, [run], [], 1.6, 1.2);
    expect(data).not.toBeNull();
    expect(data!.labels[0]).toBe('Accueil');
    const center = getPanelCenter(rv, [run], panel.id);
    expect(center).not.toBeNull();
    const look = data!.lookPoints[0];
    expect(look[0]).toBeCloseTo(center![0], 4);
    expect(look[1]).toBeCloseTo(center![1], 4);
    expect(look[2]).toBeCloseTo(center![2], 4);
  });

  it('regarde vers le point libre demandé', () => {
    const rv = resolveVenue(square16);
    const waypoints = [wp('a', -1, 0, 0, { kind: 'point', x: 1, z: 1 })];
    const data = prepareTourPlayerData(waypoints, rv, [], [], 1.6, 1.2);
    expect(data!.lookPoints[0][0]).toBeCloseTo(1, 6);
    expect(data!.lookPoints[0][2]).toBeCloseTo(1, 6);
    expect(data!.lookPoints[0][1]).toBeLessThanOrEqual(1.3);
  });

  it('applique le champ de vision et le regard devant réglés, avec bornes', () => {
    const rv = resolveVenue(square16);
    const waypoints = [wp('a', -1, 0), wp('b', 1, 0)];
    const data = prepareTourPlayerData(waypoints, rv, [], [], 1.6, 1.2, 80, 2.5);
    expect(data!.fov).toBe(80);
    expect(data!.lookAhead).toBe(2.5);
    const auto = data!.lookPoints[0];
    const p0 = data!.waypoints[0];
    expect(Math.hypot(auto[0] - p0.x, auto[2] - p0.z)).toBeCloseTo(2.5, 1);
    const clamped = prepareTourPlayerData(waypoints, rv, [], [], 1.6, 1.2, 200, 99);
    expect(clamped!.fov).toBe(95);
    expect(clamped!.lookAhead).toBe(4);
    const low = prepareTourPlayerData(waypoints, rv, [], [], 1.6, 1.2, 10, 0.01);
    expect(low!.fov).toBe(45);
    expect(low!.lookAhead).toBe(0.4);
  });

  it('évalue une pose POV par instant (export vidéo) : pause, trajet, arrivée et FOV', () => {
    const rv = resolveVenue(square16);
    const waypoints = [wp('a', -1, 0, 500), wp('b', 1, 0, 0)];
    const data = prepareTourPlayerData(waypoints, rv, [], [], 1.7, 1.2, 72, 1.2)!;
    expect(data).not.toBeNull();
    const start = evaluateTourPoseAt(data, 0);
    expect(start.position[1]).toBeCloseTo(1.7, 5);
    expect(start.position[0]).toBeCloseTo(data.waypoints[0].x, 4);
    expect(start.position[2]).toBeCloseTo(data.waypoints[0].z, 4);
    expect(start.target[0]).toBeCloseTo(data.lookPoints[0][0], 4);
    expect(start.fov).toBe(72);

    const travelStep = data.timeline.steps.find((s) => s.kind === 'travel')!;
    const mid = evaluateTourPoseAt(
      data,
      travelStep.start + travelStep.duration * 0.5
    );
    expect(mid.position[1]).toBeCloseTo(1.7, 5);
    expect(mid.position[0]).toBeGreaterThan(data.waypoints[0].x - 0.01);
    expect(mid.position[0]).toBeLessThan(data.waypoints[1].x + 0.01);
    // Le regard interpole entre les deux points de visée.
    const expectedX = (data.lookPoints[0][0] + data.lookPoints[1][0]) / 2;
    expect(mid.target[0]).toBeCloseTo(expectedX, 3);

    const end = evaluateTourPoseAt(data, data.timeline.total + 10);
    expect(end.position[0]).toBeCloseTo(data.waypoints[1].x, 4);
    expect(end.position[2]).toBeCloseTo(data.waypoints[1].z, 4);
    expect(end.target[0]).toBeCloseTo(data.lookPoints[1][0], 4);
    expect(end.fov).toBe(72);
  });
});

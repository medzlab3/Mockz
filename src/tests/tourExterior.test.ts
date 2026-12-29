import { describe, expect, it } from 'vitest';
import { DEFAULT_DOOR, DEFAULT_VENUE, VenueSpec, Waypoint } from '../space/types';
import { resolveVenue } from '../space/geometry/room';
import {
  clampWaypointPosition,
  getTourExteriorMargin,
  prepareTourPlayerData,
  TOUR_EXTERIOR_MARGIN_MAX,
  TOUR_EXTERIOR_MARGIN_MIN
} from '../space/geometry/tourMath';

const rectVenue: VenueSpec = {
  ...DEFAULT_VENUE,
  shape: 'rect',
  area: 24,
  aspect: 1.5,
  doors: [{ ...DEFAULT_DOOR, wall: 's', offset: 0.5 }]
};

const wp = (id: string, x: number, z: number): Waypoint => ({
  id,
  x,
  z,
  pauseMs: 0,
  label: '',
  target: { kind: 'auto' }
});

describe('parcours POV : sortie et départ à l’extérieur (phase 7)', () => {
  const rv = resolveVenue(rectVenue);

  it('autorise une marge extérieure bornée autour de la pièce', () => {
    const margin = getTourExteriorMargin(rv);
    expect(margin).toBeGreaterThanOrEqual(TOUR_EXTERIOR_MARGIN_MIN);
    expect(margin).toBeLessThanOrEqual(TOUR_EXTERIOR_MARGIN_MAX);
    // 24 m² ratio 1,5 → environ 6 × 4 m : marge = 3,6 m
    expect(margin).toBeCloseTo(3.6, 1);
  });

  it('conserve un point de départ à l’extérieur devant la façade', () => {
    const [x, z] = clampWaypointPosition(rv, 0.5, 4.5);
    expect(x).toBeCloseTo(0.5, 3);
    expect(z).toBeCloseTo(4.5, 3);
    // Un point loin devant la pièce reste borné à la marge extérieure
    const [fx, fz] = clampWaypointPosition(rv, 0, 50);
    expect(fx).toBe(0);
    expect(fz).toBeCloseTo(2 + getTourExteriorMargin(rv), 2);
  });

  it('borne aussi un point qui sort par le côté ou l’arrière', () => {
    const ext = getTourExteriorMargin(rv);
    const [x, z] = clampWaypointPosition(rv, -40, -40);
    expect(x).toBeCloseTo(-3 - ext, 2);
    expect(z).toBeCloseTo(-2 - ext, 2);
  });

  it('garde les points extérieurs dans les données du lecteur POV', () => {
    const data = prepareTourPlayerData(
      [wp('ext', 0, 4.2), wp('in', 0, 0), wp('out', 0, 4)],
      rv,
      [],
      [],
      1.6,
      1.4
    );
    expect(data).not.toBeNull();
    expect(data!.waypoints[0].z).toBeCloseTo(4.2, 2);
    expect(data!.waypoints[2].z).toBeCloseTo(4, 2);
    expect(data!.path.total).toBeGreaterThan(8);
  });

  it('accepte toujours un point intérieur sans le déplacer', () => {
    const [x, z] = clampWaypointPosition(rv, 1.2, -0.8);
    expect(x).toBeCloseTo(1.2, 3);
    expect(z).toBeCloseTo(-0.8, 3);
  });
});

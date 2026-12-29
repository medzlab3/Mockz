import { describe, expect, it } from 'vitest';
import {
  ZONE_PRESETS,
  createSafetyMarker,
  createZone,
  sanitizePlanBackground,
  sanitizeSafety,
  sanitizeZones,
  zoneArea
} from '../space/planData';

describe('zones, sécurité et fond de plan (données)', () => {
  it('crée une zone avec un nom unique et un identifiant dédié', () => {
    const z1 = createZone(ZONE_PRESETS[0], 0.123, -0.456, 3.004, 1.999);
    expect(z1.id.startsWith('zone_')).toBe(true);
    expect(z1.name).toBe('Accueil');
    expect(z1.x).toBe(0.12);
    expect(z1.z).toBe(-0.46);
    expect(z1.width).toBe(3);
    expect(z1.depth).toBe(2);
    expect(zoneArea(z1)).toBeCloseTo(6, 5);
    const z2 = createZone(ZONE_PRESETS[0], 0, 0, 1, 1, [{ name: 'Accueil' }]);
    expect(z2.name).toBe('Accueil 2');
    const z3 = createZone(ZONE_PRESETS[0], 0, 0, 1, 1, [{ name: 'Accueil' }, { name: 'Accueil 2' }]);
    expect(z3.name).toBe('Accueil 3');
  });

  it('borne la taille minimale d’une zone', () => {
    const z = createZone(ZONE_PRESETS[1], 0, 0, 0.01, 0.01);
    expect(z.width).toBe(0.5);
    expect(z.depth).toBe(0.5);
  });

  it('crée un équipement de sécurité', () => {
    const m = createSafetyMarker('extinguisher', 1.234, 2.006);
    expect(m.id.startsWith('saf_')).toBe(true);
    expect(m.kind).toBe('extinguisher');
    expect(m.x).toBe(1.23);
    expect(m.z).toBe(2.01);
  });

  it('nettoie des zones relues d’un projet abîmé', () => {
    const list = sanitizeZones([
      null,
      { id: 'a', name: '  ', color: 'rouge', x: 999, z: NaN, width: 0.1, depth: 999 },
      { id: 'b', name: 'Bar', color: '#e0664a', x: 1, z: 2, width: 3, depth: 2 },
      { name: 'sans id' }
    ]);
    expect(list).toHaveLength(2);
    expect(list[0].name).toBe('Zone');
    expect(list[0].color).toBe(ZONE_PRESETS[0].color);
    expect(list[0].x).toBe(200);
    expect(list[0].z).toBe(0);
    expect(list[0].width).toBe(0.5);
    expect(list[0].depth).toBe(60);
    expect(list[1]).toMatchObject({ id: 'b', name: 'Bar', color: '#e0664a' });
  });

  it('nettoie les équipements de sécurité', () => {
    const list = sanitizeSafety([
      { id: 's1', kind: 'extinguisher', x: 'x', z: 1 },
      { id: 's2', kind: 'inconnu', x: 0, z: 0 },
      { id: '', kind: 'exit', x: 0, z: 0 },
      { id: 's3', kind: 'exit', x: 0.5, z: -2 }
    ]);
    expect(list).toEqual([{ id: 's3', kind: 'exit', x: 0.5, z: -2 }]);
  });

  it('valide le fond de plan', () => {
    expect(sanitizePlanBackground({ dataUrl: 'https://exemple.fr/plan.png' })).toBeNull();
    const bg = sanitizePlanBackground({
      dataUrl: 'data:image/jpeg;base64,AAAA',
      x: 0.5,
      z: 0,
      width: 9999,
      height: 2,
      opacity: 4,
      visible: false
    });
    expect(bg).toMatchObject({ x: 0.5, width: 200, height: 2, opacity: 1, visible: false });
  });
});

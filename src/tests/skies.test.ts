import { describe, expect, it } from 'vitest';
import { AMBIENCE, resolveAmbience } from '../space/scene/ambience';

describe('ambiances Ciel de jour et Nuit', () => {
  it('expose une ambiance jour lumineuse et un repli sûr', () => {
    expect(AMBIENCE.day.exposure).toBeGreaterThan(AMBIENCE.studio.exposure);
    expect(AMBIENCE.day.hemi).toBeGreaterThan(AMBIENCE.studio.hemi);
    expect(AMBIENCE.day.key).toBeGreaterThan(AMBIENCE.studio.key);
    expect(resolveAmbience('day')).toBe(AMBIENCE.day);
    expect(resolveAmbience(undefined)).toBe(AMBIENCE.studio);
  });

  it('éclaire la nuit en bleu lunaire et assombrit le sol', () => {
    expect(AMBIENCE.night.keyColor).toBe(0xbcd2ff);
    expect(AMBIENCE.night.fillColor).toBe(0x5f80b3);
    expect(AMBIENCE.night.exposure).toBeGreaterThan(0.9);
    expect(resolveAmbience('night')).toBe(AMBIENCE.night);
  });
});

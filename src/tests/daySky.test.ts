import { describe, expect, it } from 'vitest';
import { AMBIENCE, resolveAmbience } from '../space/scene/ambience';

describe('ambiance Ciel de jour', () => {
  it('expose une ambiance jour lumineuse et un repli sûr', () => {
    expect(AMBIENCE.day.exposure).toBeGreaterThan(AMBIENCE.studio.exposure);
    expect(AMBIENCE.day.hemi).toBeGreaterThan(AMBIENCE.studio.hemi);
    expect(AMBIENCE.day.key).toBeGreaterThan(AMBIENCE.studio.key);
    expect(resolveAmbience('day')).toBe(AMBIENCE.day);
    expect(resolveAmbience(undefined)).toBe(AMBIENCE.studio);
  });
});

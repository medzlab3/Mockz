import { describe, expect, it } from 'vitest';
import {
  VideoExportOptions,
  adaptFovForAspect,
  isVideoFormatSupported,
  pickVideoMime,
  videoAspect,
  videoBitrate,
  videoDimensions
} from '../space/video/exportSettings';

describe('réglages export vidéo (format, cadrage, résolution)', () => {
  it('dimensions paysage et portrait selon la résolution', () => {
    expect(videoDimensions({ orientation: 'landscape', resolution: '720' })).toEqual({
      width: 1280,
      height: 720
    });
    expect(videoDimensions({ orientation: 'landscape', resolution: '1080' })).toEqual({
      width: 1920,
      height: 1080
    });
    expect(videoDimensions({ orientation: 'landscape', resolution: '1440' })).toEqual({
      width: 2560,
      height: 1440
    });
    expect(videoDimensions({ orientation: 'portrait', resolution: '720' })).toEqual({
      width: 720,
      height: 1280
    });
    expect(videoDimensions({ orientation: 'portrait', resolution: '1080' })).toEqual({
      width: 1080,
      height: 1920
    });
    expect(videoDimensions({ orientation: 'portrait', resolution: '1440' })).toEqual({
      width: 1440,
      height: 2560
    });
  });

  it('aspect 16:9 en paysage et 9:16 en portrait', () => {
    const base: Pick<VideoExportOptions, 'orientation' | 'resolution'> = {
      orientation: 'landscape',
      resolution: '1080'
    };
    expect(videoAspect(base)).toBeCloseTo(16 / 9, 5);
    expect(videoAspect({ ...base, orientation: 'portrait' })).toBeCloseTo(9 / 16, 5);
  });

  it('débit plus élevé en MP4 et en haute résolution', () => {
    expect(videoBitrate('mp4', '1080')).toBeGreaterThan(videoBitrate('webm', '1080'));
    expect(videoBitrate('mp4', '1440')).toBeGreaterThan(videoBitrate('mp4', '1080'));
    expect(videoBitrate('mp4', '1080')).toBeGreaterThan(videoBitrate('mp4', '720'));
    expect(videoBitrate('mp4', '1080')).toBeGreaterThanOrEqual(10_000_000);
  });

  it('élargit le champ vertical en portrait pour garder le cadrage horizontal, avec plafond', () => {
    expect(adaptFovForAspect(45, 1.78, 1.78)).toBe(45);
    expect(adaptFovForAspect(45, 1.4, 1.78)).toBe(45);
    const portrait = adaptFovForAspect(45, 1.78, 9 / 16);
    expect(portrait).toBeGreaterThan(45);
    expect(portrait).toBeLessThanOrEqual(82);
    expect(adaptFovForAspect(70, 1.78, 9 / 16)).toBeLessThanOrEqual(82);
    const mild = adaptFovForAspect(45, 1.2, 1.0);
    expect(mild).toBeGreaterThan(45);
    expect(mild).toBeLessThan(82);
  });

  it('détecte l’absence de MediaRecorder sans planter', () => {
    expect(pickVideoMime('mp4', '1080')).toBeNull();
    expect(isVideoFormatSupported('webm')).toBe(false);
  });
});

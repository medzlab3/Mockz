// ─────────────────────────────────────────────────────────────
//  Réglages d'export vidéo Espace : format, cadrage, résolution
//  Aucune dépendance DOM ici (sauf MediaRecorder pour la détection).
// ─────────────────────────────────────────────────────────────

export type VideoFormat = 'mp4' | 'webm';
export type VideoOrientation = 'landscape' | 'portrait';
export type VideoResolution = '720' | '1080' | '1440';

export interface VideoExportOptions {
  format: VideoFormat;
  orientation: VideoOrientation;
  resolution: VideoResolution;
}

export const VIDEO_DEFAULT_OPTIONS: VideoExportOptions = {
  format: 'mp4',
  orientation: 'landscape',
  resolution: '1080'
};

export const VIDEO_FORMAT_LABELS: Record<VideoFormat, string> = {
  mp4: 'MP4 · H.264',
  webm: 'WebM · VP9'
};

export const VIDEO_ORIENTATION_LABELS: Record<VideoOrientation, string> = {
  landscape: 'Paysage 16:9',
  portrait: 'Portrait 9:16'
};

export const VIDEO_RESOLUTION_LABELS: Record<VideoResolution, string> = {
  '720': 'HD 720p',
  '1080': 'Full HD 1080p',
  '1440': '2K 1440p'
};

const LANDSCAPE_DIMS: Record<VideoResolution, [number, number]> = {
  '720': [1280, 720],
  '1080': [1920, 1080],
  '1440': [2560, 1440]
};

/** Dimensions en pixels du canvas de sortie, selon cadrage et résolution. */
export function videoDimensions(options: Pick<VideoExportOptions, 'orientation' | 'resolution'>): {
  width: number;
  height: number;
} {
  const [landW, landH] = LANDSCAPE_DIMS[options.resolution] ?? LANDSCAPE_DIMS['1080'];
  return options.orientation === 'portrait'
    ? { width: landH, height: landW }
    : { width: landW, height: landH };
}

export function videoAspect(options: Pick<VideoExportOptions, 'orientation' | 'resolution'>): number {
  const d = videoDimensions(options);
  return d.width / d.height;
}

/** Débit cible : plus élevé en MP4 et en haute résolution pour un rendu net. */
export function videoBitrate(format: VideoFormat, resolution: VideoResolution): number {
  if (format === 'mp4') {
    if (resolution === '1440') return 22_000_000;
    if (resolution === '1080') return 12_000_000;
    return 8_000_000;
  }
  if (resolution === '1440') return 12_000_000;
  if (resolution === '1080') return 8_000_000;
  return 6_000_000;
}

const MP4_1440_CANDIDATES = [
  'video/mp4;codecs=avc1.640032',
  'video/mp4;codecs=avc1.640028',
  'video/mp4;codecs=avc1.4D4028',
  'video/mp4',
  'video/mp4;codecs=avc1.42E01E'
];
const MP4_CANDIDATES = [
  'video/mp4;codecs=avc1.640028',
  'video/mp4;codecs=avc1.4D4028',
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4'
];
const WEBM_CANDIDATES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

/** Codec MIME accepté par MediaRecorder, ou null si le navigateur ne sait pas encoder ce format. */
export function pickVideoMime(
  format: VideoFormat,
  resolution: VideoResolution = '1080'
): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const supported = (m: string): boolean =>
    typeof MediaRecorder.isTypeSupported === 'function'
      ? MediaRecorder.isTypeSupported(m)
      : false;
  const candidates =
    format === 'mp4'
      ? resolution === '1440'
        ? MP4_1440_CANDIDATES
        : MP4_CANDIDATES
      : WEBM_CANDIDATES;
  return candidates.find(supported) ?? null;
}

export function isVideoFormatSupported(format: VideoFormat): boolean {
  return pickVideoMime(format, '1080') !== null;
}

/**
 * En cadrage plus étroit (portrait), le champ vertical est élargi pour conserver
 * le cadrage horizontal utile de la vue affichée, sans dépasser `maxFov` pour
 * éviter une distorsion excessive.
 */
export function adaptFovForAspect(
  baseFov: number,
  referenceAspect: number,
  targetAspect: number,
  maxFov = 82
): number {
  const base = Math.max(10, Math.min(140, baseFov));
  if (!Number.isFinite(referenceAspect) || !Number.isFinite(targetAspect)) return base;
  if (referenceAspect <= 0.01 || targetAspect <= 0.01) return base;
  if (targetAspect >= referenceAspect - 1e-4) return base;
  const tanHalf = Math.tan((base * Math.PI) / 360) * (referenceAspect / targetAspect);
  const widened = (2 * Math.atan(tanHalf) * 180) / Math.PI;
  return Math.max(base, Math.min(maxFov, widened));
}

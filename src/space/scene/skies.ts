import * as THREE from 'three';

// ─────────────────────────────────────────────────────────────
//  Ciels procéduraux équirectangulaires (HDRI sans image externe)
//  - Jour : bleu atmosphérique, nuages volumétriques doux,
//    halo solaire et sol brumeux.
//  - Nuit : bleu profond, voie lactée, étoiles et sol nocturne.
// ─────────────────────────────────────────────────────────────

const SKY_W = 1024;
const SKY_H = 512;

type RGB = [number, number, number];
type Stop = [number, RGB];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smoothstep(a: number, b: number, x: number): number {
  if (b <= a) return x >= b ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function valueNoise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}

/** Bruit fractal 2D (2 à 4 octaves), utilisé pour les nuages et la voie lactée. */
function fbm2(x: number, y: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = x;
  let py = y;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise2(px, py, seed + o * 17) * amp;
    norm += amp;
    amp *= 0.5;
    px = px * 2.03 + 11.7;
    py = py * 2.01 - 6.3;
  }
  return sum / norm;
}

function valueNoise2Periodic(x: number, y: number, seed: number, period: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const wrap = (n: number) => ((n % period) + period) % period;
  const x0 = wrap(ix);
  const x1 = wrap(ix + 1);
  const a = hash2(x0, iy, seed);
  const b = hash2(x1, iy, seed);
  const c = hash2(x0, iy + 1, seed);
  const d = hash2(x1, iy + 1, seed);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}

/** Bruit fractal périodique en x (couture 360° invisible). */
function fbm2Periodic(x: number, y: number, octaves: number, seed: number, basePeriod: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = x;
  let py = y;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise2Periodic(px, py, seed + o * 17, period) * amp;
    norm += amp;
    amp *= 0.5;
    px *= 2.03;
    py = py * 2.01 - 6.3;
    period *= 2;
  }
  return sum / norm;
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function sampleStops(stops: Stop[], t: number): RGB {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      return mixRgb(c0, c1, (t - t0) / (t1 - t0));
    }
  }
  return stops[stops.length - 1][1];
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  return ctx ? [canvas, ctx] : null;
}

// ── Ciel de jour ──────────────────────────────────────────────

export function drawDaySkyCanvas(width = SKY_W, height = SKY_H): HTMLCanvasElement {
  const made = makeCanvas(width, height);
  if (!made) {
    const empty = document.createElement('canvas');
    empty.width = width;
    empty.height = height;
    return empty;
  }
  const [canvas, ctx] = made;
  const horizon = Math.floor(height * 0.5);
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const skyStops: Stop[] = [
    [0, [32, 88, 176]],
    [0.3, [58, 115, 196]],
    [0.6, [101, 152, 214]],
    [0.8, [146, 186, 226]],
    [0.92, [190, 214, 237]],
    [0.98, [218, 227, 233]],
    [1, [236, 234, 225]]
  ];
  const groundStops: Stop[] = [
    [0, [242, 239, 230]],
    [0.14, [224, 219, 208]],
    [0.45, [198, 193, 180]],
    [0.78, [176, 172, 158]],
    [1, [160, 156, 142]]
  ];

  const sunU = 0.69;
  const sunT = 0.2; // position verticale relative dans le ciel (0 zénith, 1 horizon)
  const sunAngle = sunU * Math.PI * 2;

  for (let y = 0; y < height; y++) {
    const isSky = y < horizon;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (isSky) {
        const t = y / horizon; // 0 zénith → 1 horizon
        let col = sampleStops(skyStops, t);

        // Légère modulation atmosphérique pour éviter un dégradé trop lisse.
        const u = x / width;
        const theta = u * Math.PI * 2;
        // Distance angulaire approximative au soleil (couture gérée par l'angle).
        let dTheta = theta - sunAngle;
        if (dTheta > Math.PI) dTheta -= Math.PI * 2;
        if (dTheta < -Math.PI) dTheta += Math.PI * 2;
        const dx = dTheta * (0.55 + 0.45 * Math.cos(t * Math.PI * 0.5));
        const dy = (t - sunT) * 2.1;
        const sunDist = Math.sqrt(dx * dx + dy * dy);
        const sunGlow = Math.exp(-sunDist * sunDist * 3.6);

        // Halo chaud autour du soleil.
        col = [col[0] + 36 * sunGlow, col[1] + 30 * sunGlow, col[2] + 14 * sunGlow];

        // Bandes nuageuses : champ fractal 3D continu sur 360° (couture invisible).
        const band = smoothstep(0.015, 0.12, t) * (1 - smoothstep(0.95, 1, t));
        if (band > 0.001) {
          // Les nuages s'aplatissent près de l'horizon (perspective atmosphérique).
          const P = 6;
          const vScale = 1.35 + 1.5 * t;
          const cover = fbm2Periodic(u * 3 + 0.37, t * 2.1 + 0.2, 2, 11, 3);
          const field = fbm2Periodic(u * P + 0.7, t * vScale + 0.8, 4, 29, P);
          const detail = fbm2Periodic(u * 26 + 0.4, t * 11 + 0.2, 3, 53, 26);
          // Couverture variable : grandes éclaircies et bancs plus denses.
          const threshold = 0.462 - (cover - 0.5) * 0.28;
          let density = smoothstep(threshold, threshold + 0.19, field + (detail - 0.5) * 0.17);
          // Atténuation douce vers l'horizon (brume).
          density *= band * (0.86 + 0.14 * smoothstep(0.06, 0.35, t));

          if (density > 0.002) {
            // Éclairage : on échantillonne le champ légèrement vers le soleil.
            const shift = (dTheta >= 0 ? -0.022 : 0.022) * P;
            const litField = fbm2Periodic(u * P + 0.7 + shift, t * vScale + 0.8, 4, 29, P);
            // Nuages plus denses = plus lumineux sur le dessus, ombrés dessous.
            const volume = smoothstep(threshold, threshold + 0.34, field);
            const lightSide = Math.max(0, Math.min(1, 0.56 + (litField - field) * 5.2 + (volume - 0.55) * 0.62 + (detail - 0.5) * 0.45 + sunGlow * 0.28));
            const shadow: RGB = [122, 144, 175];
            const bright: RGB = [255, 254, 250];
            const cloud = mixRgb(shadow, bright, lightSide);
            // Reflet chaud près du soleil.
            const warm = sunGlow * 0.32;
            const cc: RGB = [cloud[0] + (255 - cloud[0]) * warm, cloud[1] + (243 - cloud[1]) * warm, cloud[2] + (214 - cloud[2]) * warm];
            const alpha = Math.min(0.95, density * 0.94);
            col = [col[0] + (cc[0] - col[0]) * alpha, col[1] + (cc[1] - col[1]) * alpha, col[2] + (cc[2] - col[2]) * alpha];
          }

          // Cirrus fins en altitude.
          const cirrus = smoothstep(0.62, 0.82, fbm2Periodic(u * 14 + 0.25, t * 5.2 + 0.5, 2, 71, 14));
          if (cirrus > 0.01) {
            const cAlpha = cirrus * 0.16 * (1 - smoothstep(0.55, 0.9, t));
            col = [col[0] + (246 - col[0]) * cAlpha, col[1] + (248 - col[1]) * cAlpha, col[2] + (252 - col[2]) * cAlpha];
          }
        }

        // Léger bruit de quantification pour casser les bandes du dégradé.
        const dither = (hash2(x, y, 5) - 0.5) * 1.6;
        data[idx] = Math.max(0, Math.min(255, Math.round(col[0] + dither)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(col[1] + dither)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(col[2] + dither)));
        data[idx + 3] = 255;
      } else {
        const tg = (y - horizon) / (height - horizon);
        let col = sampleStops(groundStops, tg);
        const mottle = (fbm2((x / width) * 9.5, tg * 6.2, 2, 97) - 0.5) * 10;
        col = [col[0] + mottle, col[1] + mottle, col[2] + mottle * 0.9];
        data[idx] = Math.max(0, Math.min(255, Math.round(col[0])));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(col[1])));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(col[2])));
        data[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Disque solaire et diffusion atmosphérique par-dessus les nuages.
  const sunX = sunU * width;
  const sunY = sunT * horizon;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, width * 0.16);
  glow.addColorStop(0, 'rgba(255, 249, 232, 0.62)');
  glow.addColorStop(0.16, 'rgba(255, 242, 208, 0.28)');
  glow.addColorStop(0.45, 'rgba(255, 236, 196, 0.08)');
  glow.addColorStop(1, 'rgba(255, 236, 196, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, horizon);
  const core = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 13);
  core.addColorStop(0, 'rgba(255, 255, 246, 0.98)');
  core.addColorStop(0.35, 'rgba(255, 248, 224, 0.7)');
  core.addColorStop(1, 'rgba(255, 244, 212, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Brume d'horizon douce, commune au ciel et au sol.
  const haze = ctx.createLinearGradient(0, horizon - height * 0.06, 0, horizon + height * 0.03);
  haze.addColorStop(0, 'rgba(250, 247, 238, 0)');
  haze.addColorStop(0.55, 'rgba(250, 247, 238, 0.24)');
  haze.addColorStop(1, 'rgba(248, 244, 234, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - height * 0.06, width, height * 0.09);

  return canvas;
}

// ── Ciel de nuit ──────────────────────────────────────────────

function bandCenter(u: number): number {
  // Trajectoire ondulée et périodique de la voie lactée (couture 360° invisible).
  return 0.34 + 0.2 * Math.sin(u * Math.PI * 2 + 0.6) + 0.05 * Math.sin(u * Math.PI * 4 + 1.1);
}

function bandWidth(t: number): number {
  return 0.075 + 0.025 * Math.sin(t * Math.PI);
}

export function drawNightSkyCanvas(width = SKY_W, height = SKY_H): HTMLCanvasElement {
  const made = makeCanvas(width, height);
  if (!made) {
    const empty = document.createElement('canvas');
    empty.width = width;
    empty.height = height;
    return empty;
  }
  const [canvas, ctx] = made;
  const horizon = Math.floor(height * 0.5);
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const skyStops: Stop[] = [
    [0, [4, 8, 20]],
    [0.3, [8, 16, 38]],
    [0.62, [14, 29, 60]],
    [0.85, [24, 45, 82]],
    [1, [38, 57, 92]]
  ];
  const groundStops: Stop[] = [
    [0, [24, 34, 50]],
    [0.16, [16, 23, 36]],
    [0.55, [10, 15, 24]],
    [1, [7, 11, 18]]
  ];

  for (let y = 0; y < height; y++) {
    const isSky = y < horizon;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (isSky) {
        const t = y / horizon;
        const u = x / width;
        const theta = u * Math.PI * 2;
        const cx = Math.cos(theta);
        const sy = Math.sin(theta);
        let col = sampleStops(skyStops, t);

        // Voie lactée : bande diffuse traversant le ciel, avec veines sombres.
        const cy = bandCenter(u);
        const wBand = bandWidth(u);
        const band = Math.exp(-((t - cy) * (t - cy)) / (2 * wBand * wBand));
        if (band > 0.004) {
          const dust = fbm2(cx * 2.4 + 4.8 + t * 2.4, sy * 2.4 - 1.9 + t * 1.2, 3, 131);
          const fine = fbm2(cx * 6.5 - 2.3 + t * 4.2, sy * 6.5 + 5.7 + t * 2.1, 3, 173);
          const milky = band * (0.4 + 0.8 * dust) * (0.5 + 0.5 * fine);
          const rift = smoothstep(0.52, 0.72, fbm2(cx * 4.1 + 12.1, sy * 4.1 - 7.4 + t * 2.2, 3, 191));
          const visible = Math.max(0, 1 - rift * 0.7);
          const glow = milky * visible;
          col = [col[0] + 42 * glow, col[1] + 48 * glow, col[2] + 78 * glow];
          // Petite dominante chaude au cœur de la galaxie.
          const core = Math.exp(-((t - cy) * (t - cy)) / (2 * (wBand * 0.35) * (wBand * 0.35))) * visible;
          col = [col[0] + 18 * core, col[1] + 12 * core, col[2] + 4 * core];
        }

        // Brume nocturne très discrète près de l'horizon.
        const haze = smoothstep(0.8, 1, t);
        col = mixRgb(col, [36, 52, 80], haze * 0.35);

        const dither = (hash2(x, y, 9) - 0.5) * 1.4;
        data[idx] = Math.max(0, Math.min(255, Math.round(col[0] + dither)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(col[1] + dither)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(col[2] + dither)));
        data[idx + 3] = 255;
      } else {
        const tg = (y - horizon) / (height - horizon);
        let col = sampleStops(groundStops, tg);
        const mottle = (fbm2((x / width) * 8.5, tg * 5.4, 2, 113) - 0.5) * 5;
        col = [col[0] + mottle * 0.5, col[1] + mottle * 0.7, col[2] + mottle];
        data[idx] = Math.max(0, Math.min(255, Math.round(col[0])));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(col[1])));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(col[2])));
        data[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Étoiles : tracées en mode additif pour un rendu net et lumineux.
  const rand = mulberry32(88421);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const starColors: Array<[RGB, number]> = [
    [[255, 255, 255], 0.28],
    [[213, 227, 255], 0.26],
    [[184, 208, 255], 0.16],
    [[255, 241, 214], 0.15],
    [[255, 213, 170], 0.09],
    [[255, 180, 138], 0.04],
    [[206, 224, 255], 0.02]
  ];
  const pickColor = (): RGB => {
    let r = rand();
    for (const [c, w] of starColors) {
      if (r < w) return c;
      r -= w;
    }
    return starColors[0][0];
  };

  const drawStar = (x: number, y: number, radius: number, alpha: number, col: RGB, glow: number) => {
    if (glow > 0) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, glow);
      g.addColorStop(0, `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${alpha * 0.2})`);
      g.addColorStop(0.4, `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${alpha * 0.14})`);
      g.addColorStop(1, `rgba(${col[0]}, ${col[1]}, ${col[2]}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, glow, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  // Poussière d'étoiles très faibles dans la voie lactée.
  for (let i = 0; i < 3200; i++) {
    const u = rand();
    const cy = bandCenter(u);
    const w = bandWidth(u);
    // Distribution gaussienne approximative autour de la bande.
    const g = (rand() + rand() + rand() + rand() - 2) / 2;
    const t = cy + g * w * 1.35;
    if (t < 0.015 || t > 0.985) continue;
    const x = u * width;
    const y = t * horizon;
    const mag = Math.pow(rand(), 2.4);
    const col = pickColor();
    drawStar(x, y, 0.22 + mag * 0.42, 0.16 + mag * 0.52, col, 0);
  }

  // Étoiles réparties sur tout le ciel (magnitude : beaucoup de faibles, peu de brillantes).
  for (let i = 0; i < 1900; i++) {
    const x = rand() * width;
    const u = x / width;
    const bandProx = Math.exp(-((0.5 - bandCenter(u)) * (0.5 - bandCenter(u))) / 0.09);
    // Légère concentration vers la bande galactique.
    if (rand() < bandProx * 0.16) continue;
    const t = 0.012 + rand() * 0.965;
    const y = t * horizon;
    const m = rand();
    const mag = Math.pow(m, 3.1);
    const radius = 0.2 + mag * 0.82;
    const alpha = 0.24 + mag * 0.74;
    const col = pickColor();
    const glow = mag > 0.86 ? 1.6 + mag * 2.2 : 0;
    drawStar(x, y, radius, alpha, col, glow);
  }

  // Quelques étoiles très brillantes avec un halo marqué.
  for (let i = 0; i < 10; i++) {
    const x = (0.04 + rand() * 0.92) * width;
    const y = (0.04 + rand() * 0.62) * horizon;
    const col = pickColor();
    drawStar(x, y, 0.7 + rand() * 0.3, 0.95, col, 4 + rand() * 3.5);
  }
  ctx.restore();

  // Halo lunaire diffus (sans disque dur) pour éclairer le ciel.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const moonX = width * 0.23;
  const moonY = horizon * 0.25;
  const halo = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, width * 0.14);
  halo.addColorStop(0, 'rgba(206, 222, 255, 0.22)');
  halo.addColorStop(0.25, 'rgba(182, 205, 248, 0.1)');
  halo.addColorStop(1, 'rgba(160, 190, 240, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, horizon);
  const moon = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, 12);
  moon.addColorStop(0, 'rgba(246, 248, 255, 0.96)');
  moon.addColorStop(0.55, 'rgba(232, 239, 255, 0.85)');
  moon.addColorStop(0.8, 'rgba(210, 224, 255, 0.28)');
  moon.addColorStop(1, 'rgba(200, 216, 250, 0)');
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Brume d'horizon bleutée.
  const haze = ctx.createLinearGradient(0, horizon - height * 0.07, 0, horizon + height * 0.03);
  haze.addColorStop(0, 'rgba(48, 68, 102, 0)');
  haze.addColorStop(0.55, 'rgba(48, 68, 102, 0.28)');
  haze.addColorStop(1, 'rgba(42, 60, 92, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - height * 0.07, width, height * 0.1);

  return canvas;
}

// ── Textures Three.js ─────────────────────────────────────────

const sourceCache: Partial<Record<'day' | 'night', HTMLCanvasElement>> = {};

function makeSkyTexture(kind: 'day' | 'night'): THREE.CanvasTexture {
  if (!sourceCache[kind]) {
    sourceCache[kind] = kind === 'day' ? drawDaySkyCanvas() : drawNightSkyCanvas();
  }
  const tex = new THREE.CanvasTexture(sourceCache[kind]!);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Texture d'arrière-plan 360° du ciel de jour (bleu dégagé, nuages doux). */
export function createDaySkyTexture(): THREE.CanvasTexture {
  return makeSkyTexture('day');
}

/** Texture d'arrière-plan 360° du ciel de nuit (étoiles, voie lactée, halo lunaire). */
export function createNightSkyTexture(): THREE.CanvasTexture {
  return makeSkyTexture('night');
}

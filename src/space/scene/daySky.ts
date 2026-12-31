import * as THREE from 'three';

// ─────────────────────────────────────────────────────────────
//  Ciel de jour procédural (équirectangulaire) : luminosité
//  naturelle, horizon dégagé et quelques nuages doux, pour un
//  fond infini sans image externe (fonctionne hors ligne).
// ─────────────────────────────────────────────────────────────

const SKY_W = 1024;
const SKY_H = 512;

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

/** Peint le ciel de jour dans un canevas équirectangulaire. */
export function drawDaySkyCanvas(width = SKY_W, height = SKY_H): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const horizon = height * 0.5;

  // Dégradé vertical : zénith bleu clair, horizon lumineux, sol brumeux.
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#3f7fce');
  sky.addColorStop(0.32, '#6ba4e2');
  sky.addColorStop(0.66, '#a9cff0');
  sky.addColorStop(0.9, '#e2eff9');
  sky.addColorStop(1, '#f8f5ec');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon);

  const ground = ctx.createLinearGradient(0, horizon, 0, height);
  ground.addColorStop(0, '#f3f1e9');
  ground.addColorStop(0.18, '#e6e2d7');
  ground.addColorStop(0.55, '#cfcabc');
  ground.addColorStop(1, '#b7b3a5');
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizon, width, height - horizon);

  // Halo solaire doux, légèrement voilé.
  const sunX = width * 0.7;
  const sunY = height * 0.17;
  const sun = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, width * 0.2);
  sun.addColorStop(0, 'rgba(255, 250, 232, 0.6)');
  sun.addColorStop(0.25, 'rgba(255, 246, 222, 0.22)');
  sun.addColorStop(1, 'rgba(255, 246, 222, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, width, horizon);

  // Nuages : amas de volutes douces, répartis au-dessus de l'horizon.
  const rand = mulberry32(20260714);
  const puff = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    top: string,
    bottom: string
  ) => {
    const mid = top.replace(/[\d.]+\)$/, '0.55)');
    for (const dx of [0, -width, width]) {
      ctx.save();
      ctx.translate(cx + dx, cy);
      ctx.scale(1, ry / rx);
      // Dégradé créé dans le repère local : l'ellipse reste douce et centrée.
      const g = ctx.createRadialGradient(0, -rx * 0.12, rx * 0.08, 0, 0, rx);
      g.addColorStop(0, top);
      g.addColorStop(0.55, mid);
      g.addColorStop(1, bottom);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  const cloudCluster = (cx: number, cy: number, scale: number, opacity: number) => {
    const puffs = 5 + Math.floor(rand() * 5);
    // Ombre bleu-gris très légère sous le nuage.
    for (let i = 0; i < puffs; i++) {
      const ox = (rand() - 0.5) * 150 * scale;
      const oy = (rand() - 0.2) * 28 * scale + 10 * scale;
      const rx = (34 + rand() * 42) * scale;
      puff(cx + ox, cy + oy, rx, rx * 0.42, `rgba(168, 188, 210, ${0.26 * opacity})`, 'rgba(168, 188, 210, 0)');
    }
    // Volume principal, blanc chaud éclairé par le soleil.
    for (let i = 0; i < puffs; i++) {
      const ox = (rand() - 0.5) * 140 * scale;
      const oy = (rand() - 0.5) * 26 * scale;
      const rx = (28 + rand() * 44) * scale;
      const ry = rx * (0.4 + rand() * 0.12);
      puff(cx + ox, cy + oy, rx, ry, `rgba(255, 254, 249, ${0.93 * opacity})`, 'rgba(255, 254, 249, 0)');
    }
  };

  // Nuages hauts dans le ciel.
  for (let cluster = 0; cluster < 12; cluster++) {
    cloudCluster(
      rand() * width,
      height * (0.15 + rand() * 0.23),
      0.6 + rand() * 0.9,
      0.88
    );
  }
  // Nuages bas, proches de l'horizon : visibles dès une vue à hauteur d'homme.
  for (let cluster = 0; cluster < 8; cluster++) {
    cloudCluster(
      rand() * width,
      height * (0.39 + rand() * 0.075),
      0.5 + rand() * 0.65,
      0.76
    );
  }

  // Brume lumineuse sur la ligne d'horizon (après les nuages bas).
  const haze = ctx.createLinearGradient(0, horizon - height * 0.055, 0, horizon + height * 0.03);
  haze.addColorStop(0, 'rgba(255, 252, 243, 0)');
  haze.addColorStop(0.6, 'rgba(255, 252, 243, 0.55)');
  haze.addColorStop(1, 'rgba(255, 252, 243, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - height * 0.055, width, height * 0.085);

  // Voile de cirrus très fins en altitude.
  for (let i = 0; i < 7; i++) {
    const cx = rand() * width;
    const cy = height * (0.08 + rand() * 0.12);
    const rx = 90 + rand() * 130;
    puff(cx, cy, rx, rx * 0.14, 'rgba(255, 255, 255, 0.18)', 'rgba(255, 255, 255, 0)');
  }

  return canvas;
}

let cachedSource: HTMLCanvasElement | null = null;

/** Texture d'arrière-plan 360° (équirectangulaire) du ciel de jour. */
export function createDaySkyTexture(): THREE.CanvasTexture {
  if (!cachedSource) cachedSource = drawDaySkyCanvas();
  const tex = new THREE.CanvasTexture(cachedSource);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

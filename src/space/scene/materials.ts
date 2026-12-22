import * as THREE from 'three';

// ─────────────────────────────────────────────────────────────
//  Matériaux & textures procédurales (zéro asset externe)
// ─────────────────────────────────────────────────────────────

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Béton ciré clair, grain fin et taches douces. */
export function createConcreteTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(1337);

  ctx.fillStyle = '#c9c2b3';
  ctx.fillRect(0, 0, size, size);

  // Grandes nuances (éponges douces)
  for (let i = 0; i < 46; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 40 + rand() * 110;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rand() > 0.5;
    g.addColorStop(0, dark ? 'rgba(90,82,68,0.035)' : 'rgba(255,252,244,0.045)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Grain fin
  for (let i = 0; i < 9000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const a = 0.02 + rand() * 0.055;
    ctx.fillStyle = rand() > 0.45 ? `rgba(60,54,44,${a})` : `rgba(255,250,240,${a})`;
    const s = rand() > 0.85 ? 2 : 1;
    ctx.fillRect(x, y, s, s);
  }

  // Quelques micro-fissures très discrètes
  ctx.strokeStyle = 'rgba(86,78,64,0.12)';
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 5; i++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      x += (rand() - 0.5) * 26;
      y += (rand() - 0.5) * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Parquet chêne clair, lames verticales et veinage léger. */
export function createOakTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(4242);

  ctx.fillStyle = '#b78d5d';
  ctx.fillRect(0, 0, size, size);

  const planks = 6;
  const plankW = size / planks;

  for (let p = 0; p < planks; p++) {
    const x0 = p * plankW;
    const shade = (rand() - 0.5) * 22;
    ctx.fillStyle = `rgb(${183 + shade}, ${141 + shade}, ${93 + shade * 0.8})`;
    ctx.fillRect(x0, 0, plankW, size);

    // Veinage
    for (let i = 0; i < 26; i++) {
      const gx = x0 + rand() * plankW;
      ctx.strokeStyle = `rgba(92,62,32,${0.035 + rand() * 0.075})`;
      ctx.lineWidth = 0.6 + rand() * 1.2;
      ctx.beginPath();
      let y = -10;
      ctx.moveTo(gx, y);
      while (y < size + 10) {
        y += 18 + rand() * 26;
        ctx.lineTo(gx + Math.sin(y * 0.05 + i) * 3.5, y);
      }
      ctx.stroke();
    }

    // Joint entre lames
    ctx.fillStyle = 'rgba(58,40,22,0.5)';
    ctx.fillRect(x0, 0, 1.6, size);

    // Coupe horizontale décalée (raccords)
    const cut = (p % 2 === 0 ? 0.32 : 0.68) * size;
    ctx.fillRect(x0, cut, plankW, 1.4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Tapis rouge (moquette) : grain fin, tissage discret. */
export function createCarpetTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(777);

  ctx.fillStyle = '#7d171b';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 14000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const a = 0.03 + rand() * 0.08;
    ctx.fillStyle = rand() > 0.5 ? `rgba(35,6,8,${a})` : `rgba(190,70,70,${a * 0.7})`;
    ctx.fillRect(x, y, 1 + (rand() > 0.7 ? 1 : 0), 1);
  }
  ctx.strokeStyle = 'rgba(45,10,12,0.12)';
  ctx.lineWidth = 1;
  for (let y = 0; y < size; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

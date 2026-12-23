import { VenueSpec } from './types';

// ─────────────────────────────────────────────────────────────
//  Démo visuelle intégrée : 4 svg générés (aucun asset binaire)
//  pour voir le rendu panneaux + visuels + double-face.
// ─────────────────────────────────────────────────────────────

export const DEMO_VENUE: VenueSpec = {
  shape: 'rect',
  area: 24,
  aspect: 1.5,
  wallHeight: 2.6,
  doors: [
    {
      wall: 's',
      offset: 0.5,
      width: 1.0,
      height: 2.1,
      design: 'tower',
      color: '#c8102e',
      sign: 'VOTRE MARQUE',
      textColor: '#fffdf6',
      signAssetId: null,
      svgAssetId: null,
      svgHeight: 2.8
    }
  ],
  floor: 'red',
  walls: 'white',
  hiddenWalls: []
};

const hero = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <rect width="800" height="800" fill="#c8102e"/>
  <rect y="0" width="800" height="96" fill="#ffc300"/>
  <g fill="#ffc300">
    <circle cx="130" cy="56" r="20"/><circle cx="670" cy="56" r="20"/>
    <circle cx="400" cy="56" r="14"/>
  </g>
  <path d="M0 640 L800 560 L800 800 L0 800 Z" fill="#9d0c24"/>
  <circle cx="400" cy="340" r="190" fill="#ffc300"/>
  <circle cx="400" cy="340" r="160" fill="#fff6e2"/>
  <text x="400" y="322" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="92" fill="#c8102e">VOTRE</text>
  <text x="400" y="408" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="92" fill="#c8102e">MARQUE</text>
  <text x="400" y="690" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="52" fill="#fff6e2">Village gourmand</text>
  <text x="400" y="742" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="26" letter-spacing="6" fill="#ffd95e">DEPUIS 1998</text>
</svg>`;

const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">
  <circle cx="300" cy="270" r="196" fill="none" stroke="#ffc300" stroke-width="26"/>
  <circle cx="300" cy="270" r="150" fill="#1a1612"/>
  <text x="300" y="320" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="150" fill="#ffc300">VM</text>
  <text x="300" y="536" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="54" fill="#ffc300">VOTRE MARQUE</text>
</svg>`;

function chevrons(): string {
  let shapes = '';
  const colors = ['#c8102e', '#1a1612', '#fff6e2'];
  for (let row = 0; row < 5; row++) {
    const y = 40 + row * 100;
    const color = colors[row % colors.length];
    for (let x = -80; x < 1000; x += 120) {
      const offset = row % 2 === 0 ? 0 : 60;
      shapes += `<path d="M${x + offset} ${y + 70} L${x + offset + 34} ${y + 70} L${x + offset + 84} ${y} L${x + offset + 50} ${y} Z" fill="${color}"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500" width="1000" height="500">
  <rect width="1000" height="500" fill="#ffc300"/>
  ${shapes}
</svg>`;
}

const offer = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <rect width="800" height="800" fill="#1a1612"/>
  <circle cx="400" cy="330" r="230" fill="#c8102e"/>
  <circle cx="400" cy="330" r="190" fill="none" stroke="#ffc300" stroke-width="14" stroke-dasharray="26 18"/>
  <text x="400" y="300" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="70" fill="#fff6e2">OFFRE</text>
  <text x="400" y="408" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="138" fill="#ffc300">-20%</text>
  <rect x="120" y="616" width="560" height="92" rx="46" fill="#ffc300"/>
  <text x="400" y="678" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="46" fill="#1a1612">NOUVEAU</text>
</svg>`;

export interface DemoFile {
  name: string;
  svg: string;
}

export function buildDemoVisuals(): DemoFile[] {
  return [
    { name: 'demo-affiche-village.svg', svg: hero },
    { name: 'demo-logo-transparent.svg', svg: logo },
    { name: 'demo-motif-chevrons.svg', svg: chevrons() },
    { name: 'demo-offre-produit.svg', svg: offer }
  ];
}

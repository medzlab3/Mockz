// Assises composées : chaises autour d'une table, tabourets le long d'un comptoir.
import type { FurnitureItem } from './types';
import { createFurnitureItem } from './furniture';
import { makeId } from './utils/format';

const round = (v: number) => Math.round(v * 100) / 100;

function toWorld(item: { x: number; z: number; rotation: number }, lx: number, lz: number) {
  const c = Math.cos(item.rotation);
  const s = Math.sin(item.rotation);
  return { x: round(item.x + lx * c + lz * s), z: round(item.z - lx * s + lz * c) };
}

/** Places autour d'une table (rectangle : côtés longs ; ronde/ovale : cercle). */
export function chairsAroundTable(table: FurnitureItem, count = 4): FurnitureItem[] {
  const n = Math.max(2, Math.min(12, Math.round(count)));
  const round_ = (table.tableShape ?? 'rect') === 'round' || table.tableShape === 'oval';
  const gap = 0.55;
  const out: FurnitureItem[] = [];
  if (round_) {
    const rx = table.width / 2 + gap;
    const rz = table.depth / 2 + gap;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + Math.PI / n;
      const lx = Math.cos(a) * rx;
      const lz = Math.sin(a) * rz;
      const pos = toWorld(table, lx, lz);
      const chair = createFurnitureItem('stool', makeId('fur'), pos.x, pos.z, table.rotation);
      chair.rotation = table.rotation + Math.atan2(-lx, -lz) + Math.PI;
      out.push(chair);
    }
    return out;
  }
  const sides: Array<'long' | 'short'> = [];
  const longPlaces = Math.max(1, Math.floor(n / 2));
  const shortPlaces = Math.max(1, Math.ceil(n / 2));
  for (let i = 0; i < longPlaces; i += 1) sides.push('long');
  for (let i = 0; i < shortPlaces; i += 1) sides.push('short');
  let li = 0;
  let si = 0;
  const longCount = Math.ceil(longPlaces / 2);
  const shortCount = Math.ceil(shortPlaces / 2);
  for (let i = 0; i < n; i += 1) {
    const useLong = i < longPlaces;
    let lx: number;
    let lz: number;
    if (useLong) {
      const idx = li % Math.max(1, longCount);
      const side = li < longCount ? 1 : -1;
      const spread = (idx + 1) / (longCount + 1) - 0.5;
      lx = spread * table.width;
      lz = side * (table.depth / 2 + gap);
      li += 1;
    } else {
      const idx = si % Math.max(1, shortCount);
      const side = si < shortCount ? 1 : -1;
      const spread = (idx + 1) / (shortCount + 1) - 0.5;
      lx = side * (table.width / 2 + gap);
      lz = spread * table.depth;
      si += 1;
    }
    const pos = toWorld(table, lx, lz);
    const chair = createFurnitureItem('stool', makeId('fur'), pos.x, pos.z, table.rotation);
    chair.rotation = table.rotation + Math.atan2(-lx, -lz);
    out.push(chair);
  }
  return out;
}

/** Tabourets alignés le long du côté long d'un comptoir. */
export function stoolsAlongCounter(counter: FurnitureItem, count = 4): FurnitureItem[] {
  const n = Math.max(1, Math.min(10, Math.round(count)));
  const out: FurnitureItem[] = [];
  const spacing = counter.width / (n + 1);
  const off = counter.depth / 2 + 0.35;
  for (let i = 0; i < n; i += 1) {
    const lx = -counter.width / 2 + spacing * (i + 1);
    const pos = toWorld(counter, lx, off);
    out.push(createFurnitureItem('stool', makeId('fur'), pos.x, pos.z, counter.rotation));
  }
  return out;
}

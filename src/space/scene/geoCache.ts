// Cache des géométries du catalogue répété (Jenga, gravier, mur végétal…).
import * as THREE from 'three';

const cache = new Map<string, THREE.BufferGeometry>();

/** Renvoie la géométrie en cache pour une clé donnée, ou la crée (sans la détruire entre deux rendus). */
export function cachedGeometry<T extends THREE.BufferGeometry>(
  key: string,
  factory: () => T
): T {
  const hit = cache.get(key);
  if (hit) return hit as T;
  const geo = factory();
  cache.set(key, geo);
  return geo;
}

export function geoCacheSize(): number {
  return cache.size;
}

export function clearGeoCache(): void {
  for (const geo of cache.values()) geo.dispose();
  cache.clear();
}

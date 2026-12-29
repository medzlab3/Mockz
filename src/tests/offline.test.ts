import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  isReconnect,
  offlineMessage,
  PWA_CACHE_NAME,
  PWA_PRECACHE_URLS
} from '../utils/offline';

describe('PWA hors-ligne (7.2)', () => {
  it('compose le message hors-ligne selon la sauvegarde cloud', () => {
    expect(offlineMessage(true, true)).toBe('');
    expect(offlineMessage(false, true)).toContain('synchronisées à la reconnexion');
    expect(offlineMessage(false, false)).toContain('enregistré sur cet appareil');
  });

  it('ne déclenche la synchronisation qu’au retour de la connexion', () => {
    expect(isReconnect(true, true)).toBe(false);
    expect(isReconnect(false, false)).toBe(false);
    expect(isReconnect(true, false)).toBe(false);
    expect(isReconnect(false, true)).toBe(true);
  });

  it('fournit un service worker et un manifeste valides', () => {
    const sw = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf-8');
    expect(sw).toContain(PWA_CACHE_NAME);
    expect(sw).toContain("addEventListener('fetch'");
    expect(sw).toContain("addEventListener('install'");
    expect(PWA_PRECACHE_URLS).toContain('/index.html');
    const manifest = JSON.parse(readFileSync(resolve(process.cwd(), 'public/manifest.webmanifest'), 'utf-8'));
    expect(manifest.name).toContain('Mockz');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThan(0);
  });
});

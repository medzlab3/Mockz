// ─────────────────────────────────────────────────────────────
//  Hors-ligne : état réseau, messages et déclenchement de la
//  synchronisation au retour de la connexion (PWA hors-ligne).
// ─────────────────────────────────────────────────────────────

import { useEffect, useState } from 'react';

export const PWA_CACHE_NAME = 'mockz-static-v1';
export const PWA_PRECACHE_URLS = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg'];

export function isOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function offlineMessage(online: boolean, hasWorkspace: boolean): string {
  if (online) return '';
  return hasWorkspace
    ? 'Hors ligne · vos modifications restent sur cet appareil et seront synchronisées à la reconnexion.'
    : 'Hors ligne · vous pouvez continuer à travailler, tout est enregistré sur cet appareil.';
}

/** Vrai uniquement au passage hors ligne → en ligne (déclenche la synchro). */
export function isReconnect(wasOnline: boolean, nowOnline: boolean): boolean {
  return !wasOnline && nowOnline;
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(() => isOnline());
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);
  return online;
}

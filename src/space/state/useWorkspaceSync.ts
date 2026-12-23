import { useCallback, useEffect, useRef, useState } from 'react';
import { SpaceProject } from '../types';
import {
  loadWorkspaceProfile,
  pushProjectToCloud,
  WorkspaceProfile
} from '../cloud/workspace';

export type WorkspaceSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return 'Connexion impossible — la modification reste enregistrée sur cet appareil.';
  }
  return raw || 'Synchronisation cloud impossible.';
}

/**
 * Sauvegarde automatique de l'éditeur : locale immédiate (projectStore)
 * + envoi cloud différé si un espace de travail est connecté.
 */
export function useWorkspaceCloudSync(project: SpaceProject) {
  const [profile, setProfile] = useState<WorkspaceProfile | null>(() => loadWorkspaceProfile());
  const [status, setStatus] = useState<WorkspaceSyncStatus>(() =>
    loadWorkspaceProfile() ? 'synced' : 'local'
  );
  const [error, setError] = useState<string | null>(null);
  const lastSyncedAtRef = useRef<string>(project.updatedAt);
  const timerRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const latestRef = useRef(project);
  latestRef.current = project;

  const syncNow = useCallback(async () => {
    if (!loadWorkspaceProfile()) return;
    if (busyRef.current) return;
    busyRef.current = true;
    setStatus('syncing');
    setError(null);
    try {
      const updated = await pushProjectToCloud(latestRef.current);
      lastSyncedAtRef.current = latestRef.current.updatedAt;
      setProfile(updated);
      setStatus('synced');
    } catch (err) {
      setStatus('error');
      setError(friendlyError(err));
    } finally {
      busyRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!profile) {
      setStatus('local');
      return;
    }
    if (project.updatedAt === lastSyncedAtRef.current) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void syncNow();
    }, 2600);
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [project, profile, syncNow]);

  return { profile, status, error, syncNow };
}

// Stockage du fond de plan hors brouillon (clé locale par projet) : le
// brouillon et la synchro ne portent plus l'image, seule une référence reste.
const KEY_PREFIX = 'mockz_plan_bg_';

export function planBgStorageKey(projectId: string): string {
  return `${KEY_PREFIX}${projectId}`;
}

export function savePlanBackgroundImage(projectId: string, dataUrl: string): void {
  try {
    localStorage.setItem(planBgStorageKey(projectId), dataUrl);
  } catch {
    /* ignition quota : le brouillon garde l'image locale */
  }
}

export function loadPlanBackgroundImage(projectId: string): Promise<string | null> {
  try {
    return Promise.resolve(localStorage.getItem(planBgStorageKey(projectId)));
  } catch {
    return Promise.resolve(null);
  }
}

export function clearPlanBackgroundImage(projectId: string): void {
  try {
    localStorage.removeItem(planBgStorageKey(projectId));
  } catch {
    /* ignore */
  }
}

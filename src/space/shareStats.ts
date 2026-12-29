// ─────────────────────────────────────────────────────────────
//  Tableau de bord des liens clients : visites, dernière
//  ouverture et temps passé (données stockées avec le partage).
// ─────────────────────────────────────────────────────────────

export interface ShareVisit {
  id: string;
  /** Date d'ouverture ISO. */
  at: string;
  /** Temps passé en secondes (cumulé au fil de la visite). */
  durationSec?: number;
  device?: 'mobile' | 'desktop';
}

export const MAX_VISITS = 100;

export function createVisit(now = new Date(), isTouch = false): ShareVisit {
  return {
    id: `vis_${now.getTime().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    at: now.toISOString(),
    durationSec: 0,
    device: isTouch ? 'mobile' : 'desktop'
  };
}

/** Ajoute une visite, en gardant les plus récentes (plafond MAX_VISITS). */
export function appendVisit(visits: ShareVisit[] | undefined, visit: ShareVisit): ShareVisit[] {
  const next = [...(visits ?? []), visit];
  return next.length > MAX_VISITS ? next.slice(next.length - MAX_VISITS) : next;
}

/** Met à jour la durée de la visite en cours. */
export function closeVisit(
  visits: ShareVisit[] | undefined,
  id: string,
  durationSec: number
): ShareVisit[] {
  const sec = Math.max(0, Math.round(durationSec));
  return (visits ?? []).map((v) => (v.id === id ? { ...v, durationSec: sec } : v));
}

export interface VisitSummary {
  count: number;
  lastAt: string | null;
  totalSec: number;
  avgSec: number;
}

export function summarizeVisits(visits: ShareVisit[] | undefined): VisitSummary {
  const list = visits ?? [];
  if (list.length === 0) return { count: 0, lastAt: null, totalSec: 0, avgSec: 0 };
  let total = 0;
  let last = '';
  for (const v of list) {
    total += Math.max(0, v.durationSec ?? 0);
    if (v.at > last) last = v.at;
  }
  return {
    count: list.length,
    lastAt: last || null,
    totalSec: total,
    avgSec: Math.round(total / list.length)
  };
}

export function formatShareDuration(sec: number | undefined | null): string {
  const s = Math.max(0, Math.round(sec ?? 0));
  if (s < 60) return `${s} s`;
  if (s < 3600) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return r > 0 ? `${m} min ${r} s` : `${m} min`;
  }
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return m > 0 ? `${h} h ${m} min` : `${h} h`;
}

export function formatLastVisit(iso: string | null): string {
  if (!iso) return 'Jamais ouvert';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

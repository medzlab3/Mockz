// ─────────────────────────────────────────────────────────────
//  Mesure produit sans coût : compteurs anonymes stockés sur
//  l'appareil, envoi facultatif groupé vers un point de collecte
//  auto-hébergé (aucun service tiers, aucun identifiant).
// ─────────────────────────────────────────────────────────────

export type MetricName =
  | 'app_open_space'
  | 'app_open_print'
  | 'project_created'
  | 'share_published'
  | 'export_image'
  | 'export_video';

export const METRICS_KEY = 'mockz_product_metrics_v1';
export const METRICS_SETTINGS_KEY = 'mockz_product_metrics_settings_v1';

export interface MetricsData {
  since: string;
  counts: Partial<Record<MetricName, number>>;
  lastAt: string | null;
}

export interface MetricsSettings {
  /** Compteurs locaux activés (par défaut oui, rien ne quitte l'appareil). */
  enabled: boolean;
  /** Point de collecte auto-hébergé (POST JSON groupé), facultatif. */
  endpoint: string | null;
}

export const DEFAULT_METRICS_SETTINGS: MetricsSettings = { enabled: true, endpoint: null };

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export const METRIC_LABELS: Record<MetricName, string> = {
  app_open_space: 'Ouvertures du studio Espace',
  app_open_print: 'Ouvertures du studio Print',
  project_created: 'Projets créés',
  share_published: 'Liens client publiés',
  export_image: 'Exports d’image',
  export_video: 'Exports de vidéo'
};

export function readMetrics(storage?: StorageLike | null): MetricsData {
  try {
    const st = storage ?? defaultStorage();
    const raw = st?.getItem(METRICS_KEY);
    if (!raw) return { since: new Date().toISOString(), counts: {}, lastAt: null };
    const parsed = JSON.parse(raw) as Partial<MetricsData>;
    const counts: Partial<Record<MetricName, number>> = {};
    for (const key of Object.keys(METRIC_LABELS) as MetricName[]) {
      const v = parsed.counts?.[key];
      if (typeof v === 'number' && v > 0) counts[key] = v;
    }
    return {
      since: typeof parsed.since === 'string' ? parsed.since : new Date().toISOString(),
      counts,
      lastAt: typeof parsed.lastAt === 'string' ? parsed.lastAt : null
    };
  } catch {
    return { since: new Date().toISOString(), counts: {}, lastAt: null };
  }
}

export function recordMetric(name: MetricName, storage?: StorageLike | null, at = new Date().toISOString()): MetricsData {
  const data = readMetrics(storage);
  const next: MetricsData = {
    since: data.since,
    counts: { ...data.counts, [name]: (data.counts[name] ?? 0) + 1 },
    lastAt: at
  };
  try {
    const st = storage ?? defaultStorage();
    st?.setItem(METRICS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

/** Enregistre un événement une seule fois par session (évite le double montage React). */
export function recordOncePerSession(name: MetricName): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    const key = `mockz_metric_once_${name}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch {
    /* ignore */
  }
  recordMetric(name);
}

export function readMetricsSettings(storage?: StorageLike | null): MetricsSettings {
  try {
    const st = storage ?? defaultStorage();
    const raw = st?.getItem(METRICS_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_METRICS_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<MetricsSettings>;
    return {
      enabled: parsed.enabled !== false,
      endpoint: typeof parsed.endpoint === 'string' && parsed.endpoint.trim() ? parsed.endpoint.trim() : null
    };
  } catch {
    return { ...DEFAULT_METRICS_SETTINGS };
  }
}

export function saveMetricsSettings(settings: MetricsSettings, storage?: StorageLike | null): void {
  try {
    const st = storage ?? defaultStorage();
    st?.setItem(
      METRICS_SETTINGS_KEY,
      JSON.stringify({ enabled: settings.enabled !== false, endpoint: settings.endpoint?.trim() || null })
    );
  } catch {
    /* ignore */
  }
}

export function metricSummary(data: MetricsData): Array<{ key: MetricName; label: string; count: number }> {
  return (Object.keys(METRIC_LABELS) as MetricName[]).map((key) => ({
    key,
    label: METRIC_LABELS[key],
    count: data.counts[key] ?? 0
  }));
}

export function safeCollectorUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (!v) return null;
  try {
    const url = new URL(v);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export interface MetricsBatch {
  sentAt: string;
  since: string;
  counts: Partial<Record<MetricName, number>>;
}

export function buildMetricsBatch(data: MetricsData, at = new Date().toISOString()): MetricsBatch {
  return { sentAt: at, since: data.since, counts: { ...data.counts } };
}

/** Envoi groupé facultatif vers un collecteur auto-hébergé. */
export async function flushMetrics(
  settings: MetricsSettings,
  storage?: StorageLike | null,
  fetchImpl: typeof fetch = fetch
): Promise<boolean> {
  if (!settings.enabled) return false;
  const endpoint = safeCollectorUrl(settings.endpoint);
  if (!endpoint) return false;
  const data = readMetrics(storage);
  if (Object.keys(data.counts).length === 0) return false;
  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildMetricsBatch(data))
    });
    return res.ok;
  } catch {
    return false;
  }
}

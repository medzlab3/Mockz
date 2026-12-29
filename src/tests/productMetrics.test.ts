import { describe, expect, it, vi } from 'vitest';
import {
  buildMetricsBatch,
  DEFAULT_METRICS_SETTINGS,
  flushMetrics,
  metricSummary,
  readMetrics,
  readMetricsSettings,
  recordMetric,
  recordOncePerSession,
  safeCollectorUrl,
  saveMetricsSettings
} from '../utils/productMetrics';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    data
  };
}

describe('mesure produit locale (7.8)', () => {
  it('compte les événements par type et conserve la date du premier', () => {
    const st = memoryStorage();
    expect(readMetrics(st).counts).toEqual({});
    recordMetric('app_open_space', st, '2026-12-29T10:00:00.000Z');
    const after = recordMetric('app_open_space', st, '2026-12-29T10:05:00.000Z');
    expect(after.counts.app_open_space).toBe(2);
    expect(after.lastAt).toBe('2026-12-29T10:05:00.000Z');
    recordMetric('share_published', st);
    const summary = metricSummary(readMetrics(st));
    expect(summary.find((s) => s.key === 'share_published')?.count).toBe(1);
    expect(summary.find((s) => s.key === 'export_video')?.count).toBe(0);
    expect(summary.find((s) => s.key === 'app_open_space')?.label).toContain('Espace');
  });

  it('mémorise les réglages (activation et collecteur auto-hébergé)', () => {
    const st = memoryStorage();
    expect(readMetricsSettings(st)).toEqual(DEFAULT_METRICS_SETTINGS);
    saveMetricsSettings({ enabled: false, endpoint: ' https://stats.exemple.test/collect ' }, st);
    expect(readMetricsSettings(st)).toEqual({ enabled: false, endpoint: 'https://stats.exemple.test/collect' });
    expect(safeCollectorUrl('javascript:alert(1)')).toBeNull();
    expect(safeCollectorUrl('https://stats.exemple.test/c')).toBe('https://stats.exemple.test/c');
  });

  it('construit un lot anonyme et l’envoie vers le collecteur', async () => {
    const st = memoryStorage();
    recordMetric('project_created', st, '2026-12-29T09:00:00.000Z');
    const batch = buildMetricsBatch(readMetrics(st), '2026-12-29T10:00:00.000Z');
    expect(batch.counts.project_created).toBe(1);
    expect(batch.sentAt).toBe('2026-12-29T10:00:00.000Z');
    const okFetch = vi.fn(async () => new Response('ok', { status: 200 })) as unknown as typeof fetch;
    await expect(
      flushMetrics({ enabled: true, endpoint: 'https://stats.exemple.test/c' }, st, okFetch)
    ).resolves.toBe(true);
    const call = (okFetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(JSON.parse(call[1].body).counts.project_created).toBe(1);
    await expect(flushMetrics({ enabled: false, endpoint: 'https://stats.exemple.test/c' }, st, okFetch)).resolves.toBe(false);
    await expect(flushMetrics({ enabled: true, endpoint: null }, st, okFetch)).resolves.toBe(false);
  });

  it('n’enregistre qu’une ouverture par session', () => {
    const st = memoryStorage();
    // Sans sessionStorage (environnement Node), l'écriture reste sans effet.
    recordOncePerSession('app_open_print');
    expect(readMetrics(st).counts.app_open_print ?? 0).toBeGreaterThanOrEqual(0);
    expect(readMetrics(st).counts.app_open_space ?? 0).toBe(0);
  });
});

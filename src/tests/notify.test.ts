import { describe, expect, it, vi } from 'vitest';
import {
  buildWebhookPayload,
  dispatchWebhook,
  mailtoHref,
  safeEmail,
  safeWebhookUrl
} from '../space/notify';

describe('notifications webhook et e-mail (phase 6)', () => {
  it('valide les URL de webhook et les adresses e-mail', () => {
    expect(safeWebhookUrl('https://exemple.test/hook')).toBe('https://exemple.test/hook');
    expect(safeWebhookUrl(' http://localhost:9000/x ')).toBe('http://localhost:9000/x');
    expect(safeWebhookUrl('javascript:alert(1)')).toBeNull();
    expect(safeWebhookUrl('ftp://exemple.test/hook')).toBeNull();
    expect(safeWebhookUrl('pas une url')).toBeNull();
    expect(safeWebhookUrl('')).toBeNull();
    expect(safeWebhookUrl(null)).toBeNull();
    expect(safeEmail('studio@exemple.test')).toBe('studio@exemple.test');
    expect(safeEmail(' studio@exemple.test ')).toBe('studio@exemple.test');
    expect(safeEmail('studio@')).toBeNull();
    expect(safeEmail('pas un email')).toBeNull();
    expect(safeEmail(null)).toBeNull();
  });

  it('construit un payload webhook limité en longueur', () => {
    const payload = buildWebhookPayload('comment', 'Stand A', 'x'.repeat(900), { variant: 'Variante A' }, '2026-12-29T10:00:00.000Z');
    expect(payload.event).toBe('comment');
    expect(payload.project).toBe('Stand A');
    expect(payload.text).toHaveLength(600);
    expect(payload.variant).toBe('Variante A');
    expect(payload.at).toBe('2026-12-29T10:00:00.000Z');
  });

  it('compose un lien mailto encodé', () => {
    const href = mailtoHref('studio@exemple.test', 'Retours & suite', 'Ligne 1\nLigne 2');
    expect(href.startsWith('mailto:studio%40exemple.test?subject=')).toBe(true);
    expect(href).toContain('Retours%20%26%20suite');
    expect(href).toContain('Ligne%201%0ALigne%202');
  });

  it('envoie le webhook en POST JSON et échoue proprement', async () => {
    const okFetch = vi.fn(async () => new Response('ok', { status: 200 })) as unknown as typeof fetch;
    const payload = buildWebhookPayload('vote', 'Stand A', 'Awa a voté');
    await expect(dispatchWebhook('https://exemple.test/hook', payload, okFetch)).resolves.toBe(true);
    const call = (okFetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(call[0]).toBe('https://exemple.test/hook');
    expect(call[1].method).toBe('POST');
    expect(call[1].headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(call[1].body)).toMatchObject({ event: 'vote', project: 'Stand A' });

    const badFetch = vi.fn(async () => {
      throw new Error('network');
    }) as unknown as typeof fetch;
    await expect(dispatchWebhook('https://exemple.test/hook', payload, badFetch)).resolves.toBe(false);
    await expect(dispatchWebhook('javascript:alert(1)', payload, okFetch)).resolves.toBe(false);
    await expect(dispatchWebhook(null, payload, okFetch)).resolves.toBe(false);
    expect((okFetch as unknown as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  });
});

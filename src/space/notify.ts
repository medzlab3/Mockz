// ─────────────────────────────────────────────────────────────
//  Notifications : webhook (POST JSON) et e-mail (lien mailto).
//  Aucun service payant, aucun secret stocké.
// ─────────────────────────────────────────────────────────────

export type NotifyKind = 'comment' | 'vote' | 'validation' | 'bat';

export interface NotifyPayload {
  event: NotifyKind;
  project: string;
  text: string;
  at: string;
  [key: string]: unknown;
}

/** N'accepte qu'une URL http(s) absolue. */
export function safeWebhookUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (!v) return null;
  try {
    const url = new URL(v);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function safeEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (!v) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
}

export function buildWebhookPayload(
  event: NotifyKind,
  project: string,
  text: string,
  extra: Record<string, unknown> = {},
  at = new Date().toISOString()
): NotifyPayload {
  return { event, project, text: text.slice(0, 600), at, ...extra };
}

export function mailtoHref(
  email: string,
  subject: string,
  body: string
): string {
  return `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(
    subject.slice(0, 140)
  )}&body=${encodeURIComponent(body.slice(0, 1500))}`;
}

/** Envoie le webhook sans bloquer le client (échec silencieux, délai 4 s max). */
export async function dispatchWebhook(
  url: string | null | undefined,
  payload: NotifyPayload,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 4000
): Promise<boolean> {
  const clean = safeWebhookUrl(url);
  if (!clean) return false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const timeout = new Promise<Response>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    });
    const res = await Promise.race([
      fetchImpl(clean, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }),
      timeout
    ]);
    return res.ok;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

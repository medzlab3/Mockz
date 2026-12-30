// Signature manuscrite et consentement horodaté.
import type { ShareConsent } from './types';

export const DEFAULT_CONSENT_TEXT =
  'Je confirme avoir pris connaissance de la maquette et j’autorise sa validation.';

const DATA_URL_RE = /^data:image\/(png|jpeg);base64,[a-zA-Z0-9+/=]+$/;

/** Accepte uniquement une image PNG/JPEG en data URL, taille plafonnée. */
export function sanitizeSignatureDataUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length > 300_000) return null;
  return DATA_URL_RE.test(raw) ? raw : null;
}

export function buildConsent(
  text: string,
  author: string,
  at: Date = new Date(),
  signatureDataUrl?: unknown
): ShareConsent {
  const clean = text.trim().slice(0, 400) || DEFAULT_CONSENT_TEXT;
  return {
    text: clean,
    author: author.trim().slice(0, 60) || 'Client',
    at: at.toISOString(),
    signatureDataUrl: sanitizeSignatureDataUrl(signatureDataUrl)
  };
}

export function formatConsentLine(consent: ShareConsent | null | undefined): string {
  if (!consent) return '';
  const d = new Date(consent.at);
  const when = Number.isNaN(d.getTime()) ? consent.at : d.toLocaleString('fr-FR');
  return `${consent.author} · ${when} · ${consent.signatureDataUrl ? 'signature manuscrite' : 'sans signature'}`;
}

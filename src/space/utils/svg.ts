// ─────────────────────────────────────────────────────────────
//  Utilitaires SVG — préparation pour <img>/canvas et décodage
// ─────────────────────────────────────────────────────────────

function parseLen(v: string | null): number | null {
  if (!v || v.includes('%')) return null;
  const m = /([\d.]+)/.exec(v);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function setAttr(tag: string, name: string, value: string): string {
  const re = new RegExp(`(\\s${name}\\s*=\\s*["'])[^"']*(["'])`, 'i');
  if (re.test(tag)) return tag.replace(re, `$1${value}$2`);
  return tag.replace(/>$/, ` ${name}="${value}">`);
}

/**
 * Prépare un SVG (export Illustrator) pour l'affichage : dimensions explicites
 * déduites du viewBox, taille bornée, scripts retirés, dataURL encodée.
 */
export function prepareSvgSource(
  raw: string,
  maxSide = 2048
): { dataUrl: string; width: number; height: number; text: string } {
  let text = raw.trim();
  const svgMatch = /<svg\b[^>]*>/i.exec(text);
  if (!svgMatch) throw new Error('SVG invalide');
  const openTag = svgMatch[0];

  const vbMatch = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(
    openTag
  );
  const vbW = vbMatch ? parseFloat(vbMatch[1]) : null;
  const vbH = vbMatch ? parseFloat(vbMatch[2]) : null;

  const wAttr = /(?:^|\s)width\s*=\s*["']([^"']+)["']/i.exec(openTag)?.[1] ?? null;
  const hAttr = /(?:^|\s)height\s*=\s*["']([^"']+)["']/i.exec(openTag)?.[1] ?? null;
  let w = parseLen(wAttr) ?? vbW ?? 1024;
  let h = parseLen(hAttr) ?? vbH ?? 1024;

  if (!parseLen(wAttr) && !parseLen(hAttr) && vbW && vbH) {
    w = vbW;
    h = vbH;
  } else if (!parseLen(hAttr) && parseLen(wAttr) && vbW && vbH) {
    h = (w * vbH) / vbW;
  } else if (!parseLen(wAttr) && parseLen(hAttr) && vbW && vbH) {
    w = (h * vbW) / vbH;
  }

  const scale = Math.min(1, maxSide / Math.max(w, h));
  const outW = Math.max(1, Math.round(w * scale));
  const outH = Math.max(1, Math.round(h * scale));

  let newOpen = setAttr(openTag, 'width', String(outW));
  newOpen = setAttr(newOpen, 'height', String(outH));
  if (!vbMatch) newOpen = setAttr(newOpen, 'viewBox', `0 0 ${outW} ${outH}`);
  text = text.replace(openTag, newOpen);
  text = text.replace(/<script[\s\S]*?<\/script>/gi, '');

  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  return { dataUrl, width: outW, height: outH, text };
}

/** Retrouve le texte SVG depuis une dataURL (encodée ou base64). */
export function decodeSvgDataUrl(dataUrl: string): string {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return '';
  const header = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  if (header.includes(';base64')) {
    try {
      return atob(body);
    } catch {
      return '';
    }
  }
  try {
    return decodeURIComponent(body);
  } catch {
    return body;
  }
}

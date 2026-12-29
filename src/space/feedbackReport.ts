// ─────────────────────────────────────────────────────────────
//  Récapitulatif PDF des retours client : modèle pur + rendu
//  canvas pages A4 → PDF multipage (écrivain PDF existant).
// ─────────────────────────────────────────────────────────────

import type {
  PanelRun,
  SpaceBatApproval,
  SpaceComment,
  SpaceCommentTarget,
  SpaceValidation,
  SpaceVote
} from './types';
import { findPanelLocation } from './cloud/snapshot';
import { CLIENT_STEPS } from './shareLink';
import { buildMultiPagePdf } from '../print/pdfPages';
import { downloadBytes, slugifyName } from '../print/printExporters';

export interface ReportInput {
  projectName: string;
  clientName?: string;
  version: number;
  publishedAt?: string;
  bat?: SpaceBatApproval | null;
  comments: SpaceComment[];
  validations?: SpaceValidation[];
  votes?: SpaceVote[];
  variants?: Array<{ id: string; name: string }>;
  runs: PanelRun[];
  generatedAt?: string;
}

export interface ReportComment {
  index: number;
  target: string;
  author: string;
  date: string;
  text: string;
  resolved: boolean;
  replies: Array<{ author: string; date: string; text: string }>;
  capture?: string;
  variant?: string;
}

export interface FeedbackReportModel {
  title: string;
  subtitle: string;
  generatedAt: string;
  summary: Array<{ label: string; value: string }>;
  batLine: string | null;
  validations: Array<{ step: string; author: string; date: string }>;
  votes: Array<{ name: string; count: number; voters: string }>;
  comments: ReportComment[];
}

function displayDate(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

export function commentReportTarget(runs: PanelRun[], target: SpaceCommentTarget): string {
  if (target.kind !== 'panel') return 'Remarque générale';
  const loc = findPanelLocation(runs, target.anchor.panelId);
  const wall = target.anchor.wall;
  const names: Record<string, string> = {
    n: 'Fond',
    s: 'Façade',
    w: 'Gauche',
    e: 'Droite',
    circle: 'Mur circulaire'
  };
  const num = loc?.index ?? target.anchor.panelIndex;
  return `Panneau ${num} · ${names[wall] ?? wall} · ${
    target.anchor.face === 'inner' ? 'intérieur' : 'extérieur'
  }`;
}

export function buildFeedbackReport(input: ReportInput): FeedbackReportModel {
  const comments: ReportComment[] = input.comments.map((c, i) => ({
    index: i + 1,
    target: commentReportTarget(input.runs, c.target),
    author: c.author || 'Client',
    date: displayDate(c.createdAt),
    text: c.text,
    resolved: !!c.resolved,
    replies: (c.replies ?? []).map((r) => ({
      author: r.author || 'Équipe',
      date: displayDate(r.createdAt),
      text: r.text
    })),
    ...(c.capture ? { capture: c.capture } : {}),
    ...(c.variantId
      ? {
          variant:
            input.variants?.find((v) => v.id === c.variantId)?.name ?? 'Variante'
        }
      : {})
  }));
  const validations = (input.validations ?? []).map((v) => ({
    step: CLIENT_STEPS.find((s) => s.id === v.step)?.label ?? v.step,
    author: v.author || 'Client',
    date: displayDate(v.validatedAt)
  }));
  const votes = (input.variants ?? []).map((v) => {
    const forVariant = (input.votes ?? []).filter((x) => x.variantId === v.id);
    return {
      name: v.name,
      count: forVariant.length,
      voters: forVariant.map((x) => x.author).join(', ')
    };
  });
  const unresolved = comments.filter((c) => !c.resolved).length;
  const bat = input.bat;
  const summary: Array<{ label: string; value: string }> = [
    { label: 'Publication', value: `Version ${input.version}${input.publishedAt ? ` · ${displayDate(input.publishedAt)}` : ''}` },
    { label: 'Commentaires', value: `${comments.length} (${unresolved} à traiter)` },
    { label: 'Étapes validées', value: `${validations.length} / ${CLIENT_STEPS.length}` },
    { label: 'BAT', value: bat ? `Validé par ${bat.name} · v${bat.version}` : 'En attente' }
  ];
  return {
    title: input.projectName || 'Mon espace',
    subtitle: input.clientName ? `Retours client · ${input.clientName}` : 'Retours client',
    generatedAt: displayDate(input.generatedAt ?? new Date().toISOString()),
    summary,
    batLine: bat
      ? `Bon à tirer validé par ${bat.name} le ${displayDate(bat.approvedAt)} (version ${bat.version}).${
          bat.notes ? ` Notes : ${bat.notes}` : ''
        }`
      : null,
    validations,
    votes,
    comments
  };
}

export function feedbackReportFilename(projectName: string, iso = new Date().toISOString()): string {
  const slug = slugifyName(projectName || 'espace');
  return `retours-${slug}-${iso.slice(0, 10)}.pdf`;
}

/** Découpe un texte en lignes d'au plus maxChars caractères (coupe aux espaces). */
export function wrapReportText(text: string, maxChars: number): string[] {
  const limit = Math.max(8, Math.floor(maxChars));
  const lines: string[] = [];
  for (const paragraph of (text || '').split(/\n+/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    let line = '';
    for (const word of words) {
      if (!line) {
        if (word.length <= limit) {
          line = word;
        } else {
          let rest = word;
          while (rest.length > limit) {
            lines.push(rest.slice(0, limit));
            rest = rest.slice(limit);
          }
          line = rest;
        }
      } else if (line.length + 1 + word.length <= limit) {
        line += ` ${word}`;
      } else {
        lines.push(line);
        line = word.length <= limit ? word : '';
        if (word.length > limit) {
          let rest = word;
          while (rest.length > limit) {
            lines.push(rest.slice(0, limit));
            rest = rest.slice(limit);
          }
          line = rest;
        }
      }
    }
    if (line) lines.push(line);
  }
  return lines.length > 0 ? lines : [''];
}

// ── Rendu PDF (navigateur uniquement) ───────────────────────

function loadReportImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    } catch {
      resolve(null);
    }
  });
}

async function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.86): Promise<Uint8Array> {
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = dataUrl.split(',')[1] ?? '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export interface FeedbackReportPdfResult {
  filename: string;
  pages: number;
  bytes: number;
}

export async function exportFeedbackReportPdf(
  model: FeedbackReportModel
): Promise<FeedbackReportPdfResult> {
  const W = 1240;
  const H = 1754;
  const M = 96;
  const pages: Uint8Array[] = [];
  let canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  let ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponible');
  let y = M;

  const paintBackground = () => {
    if (!ctx) return;
    ctx.fillStyle = '#fbf9f4';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffc300';
    ctx.fillRect(M, M - 34, 54, 7);
    ctx.fillStyle = '#8a7a5c';
    ctx.font = '600 17px -apple-system, "Segoe UI", Helvetica, sans-serif';
    ctx.fillText('Mockz · Récapitulatif des retours', M + 68, M - 24);
    ctx.textAlign = 'right';
    ctx.fillText(model.generatedAt, W - M, M - 24);
    ctx.textAlign = 'left';
    ctx.strokeStyle = '#e2dccf';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(M, M + 4);
    ctx.lineTo(W - M, M + 4);
    ctx.stroke();
    y = M + 40;
  };

  const pushPage = async () => {
    if (!ctx) return;
    ctx.fillStyle = '#8a7a5c';
    ctx.font = '500 16px -apple-system, "Segoe UI", Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Page ${pages.length + 1}`, W / 2, H - 42);
    ctx.textAlign = 'left';
    pages.push(await canvasToJpegBytes(canvas));
  };

  const newPage = async () => {
    await pushPage();
    canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d');
    paintBackground();
  };

  const ensureSpace = async (needed: number) => {
    if (y + needed > H - M) await newPage();
  };

  const drawText = (
    text: string,
    opts: { size?: number; bold?: boolean; color?: string; x?: number; indent?: number; lineGap?: number }
  ) => {
    if (!ctx) return;
    const size = opts.size ?? 21;
    const x = (opts.x ?? M) + (opts.indent ?? 0);
    const maxChars = Math.floor((W - M - x) / (size * 0.54));
    const lines = wrapReportText(text, maxChars);
    ctx.font = `${opts.bold ? '700' : '400'} ${size}px -apple-system, "Segoe UI", Helvetica, sans-serif`;
    ctx.fillStyle = opts.color ?? '#1b1814';
    for (const line of lines) {
      ctx.fillText(line, x, y);
      y += size * (opts.lineGap ?? 1.35);
    }
  };

  const heading = async (text: string) => {
    await ensureSpace(64);
    y += 14;
    if (!ctx) return;
    ctx.font = '700 24px -apple-system, "Segoe UI", Helvetica, sans-serif';
    ctx.fillStyle = '#1b1814';
    ctx.fillText(text, M, y);
    y += 34;
  };

  paintBackground();
  // Titre
  if (!ctx) throw new Error('Canvas indisponible');
  ctx.font = '800 46px -apple-system, "Segoe UI", Helvetica, sans-serif';
  ctx.fillStyle = '#1b1814';
  const titleLines = wrapReportText(model.title, 28);
  for (const line of titleLines.slice(0, 2)) {
    ctx.fillText(line, M, y + 30);
    y += 52;
  }
  y += 8;
  drawText(model.subtitle, { size: 22, color: '#6d6149' });
  y += 18;
  for (const row of model.summary) {
    await ensureSpace(34);
    if (!ctx) return { filename: '', pages: 0, bytes: 0 };
    ctx.font = '700 19px -apple-system, "Segoe UI", Helvetica, sans-serif';
    ctx.fillStyle = '#6d6149';
    ctx.fillText(row.label, M, y);
    ctx.fillStyle = '#1b1814';
    ctx.fillText(row.value, M + 260, y);
    y += 30;
  }

  if (model.batLine) {
    await heading('Bon à tirer');
    drawText(model.batLine, { size: 20 });
    y += 8;
  }
  if (model.validations.length > 0) {
    await heading('Validation par étape');
    for (const v of model.validations) {
      await ensureSpace(34);
      drawText(`✓ ${v.step} · ${v.author} · ${v.date}`, { size: 20 });
      y += 4;
    }
  }
  if (model.votes.length > 0) {
    await heading('Votes des variantes');
    for (const v of model.votes) {
      await ensureSpace(34);
      drawText(`${v.name} : ${v.count} vote${v.count > 1 ? 's' : ''}${v.voters ? ` (${v.voters})` : ''}`, {
        size: 20
      });
      y += 4;
    }
  }

  await heading(`Commentaires (${model.comments.length})`);
  if (model.comments.length === 0) {
    drawText('Aucun commentaire pour le moment.', { size: 20, color: '#6d6149' });
  }
  for (const c of model.comments) {
    await ensureSpace(120);
    const badge = `${c.index}. ${c.target}${c.variant ? ` · ${c.variant}` : ''}${
      c.resolved ? ' · traité' : ''
    }`;
    drawText(badge, { size: 20, bold: true, color: '#6d6149' });
    drawText(`${c.author} · ${c.date}`, { size: 18, color: '#8a7a5c' });
    y += 2;
    drawText(c.text, { size: 21 });
    y += 6;
    for (const r of c.replies) {
      await ensureSpace(60);
      drawText(`↳ ${r.author} · ${r.date}`, { size: 18, bold: true, color: '#6d6149', indent: 24 });
      drawText(r.text, { size: 19, color: '#3b3327', indent: 24 });
      y += 4;
    }
    if (c.capture) {
      const img = await loadReportImage(c.capture);
      if (img) {
        const maxW = 360;
        const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
        const drawW = maxW;
        const drawH = Math.round(drawW * ratio);
        await ensureSpace(drawH + 20);
        if (ctx) {
          ctx.drawImage(img, M, y, drawW, drawH);
          ctx.strokeStyle = '#e2dccf';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(M, y, drawW, drawH);
        }
        y += drawH + 18;
      }
    }
    y += 12;
  }

  await pushPage();
  const pdf = buildMultiPagePdf(
    pages.map((jpeg) => ({
      jpeg,
      width: W,
      height: H,
      pageWidthPt: 595.28,
      pageHeightPt: 841.89
    })),
    { title: `Retours · ${model.title}`, author: 'Mockz', subject: model.subtitle }
  );
  const filename = feedbackReportFilename(model.title);
  downloadBytes(pdf, filename, 'application/pdf');
  return { filename, pages: pages.length, bytes: pdf.length };
}

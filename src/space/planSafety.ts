import type { ResolvedVenue } from './geometry/room';
import type { SafetyMarker } from './types';
import type { PlanMetrics } from './geometry/planMetrics';

export type SafetyStatus = 'ok' | 'warn' | 'bad';

export interface SafetyCheck {
  id: string;
  label: string;
  status: SafetyStatus;
  detail: string;
}

/** Nombre d'extincteurs conseillé : 1 par tranche de 200 m² (minimum 1). */
export function recommendedExtinguishers(area: number): number {
  return Math.max(1, Math.ceil(Math.max(0, area) / 200));
}

/** Largeur de passage requise pour l'évacuation : 1 unité de 0,90 m par 100 personnes. */
export function requiredExitWidth(capacity: number): number {
  return Math.max(0.9, Math.ceil(Math.max(0, capacity) / 100) * 0.9);
}

export const SAFETY_MIN_DOOR_CLEARANCE = 1.2;
export const SAFETY_GOOD_PASSAGE = 0.9;
export const SAFETY_MIN_PASSAGE = 0.6;

export interface SafetyInput {
  rv: ResolvedVenue;
  safety?: SafetyMarker[];
  metrics: PlanMetrics;
}

const fmt = (v: number) => v.toFixed(2).replace('.', ',');

/**
 * Contrôles de sécurité indicatifs (ordres de grandeur, à valider selon la
 * réglementation locale du lieu) : effectif, issues, dégagements, passages,
 * extincteurs et poste de secours.
 */
export function runSafetyChecks(input: SafetyInput): SafetyCheck[] {
  const { rv, metrics } = input;
  const markers = input.safety ?? [];
  const checks: SafetyCheck[] = [];

  // Effectif présent vs capacité debout.
  const effectifOk = metrics.people <= metrics.capacity;
  checks.push({
    id: 'effectif',
    label: 'Effectif et capacité',
    status: effectifOk ? 'ok' : 'warn',
    detail: effectifOk
      ? `${metrics.people} personne${metrics.people > 1 ? 's' : ''} pour ${metrics.capacity} places debout (1,5 m² par personne).`
      : `${metrics.people} personnes pour ${metrics.capacity} places debout : réduisez l’effectif ou agrandissez l’espace.`
  });

  // Issues de secours : portes + issues repérées sur le plan.
  const doorWidth = (rv.doors ?? []).reduce((sum, d) => sum + Math.max(0, d.width), 0);
  const exitMarkers = markers.filter((m) => m.kind === 'exit');
  const exitCount = (rv.doors?.length ?? 0) + exitMarkers.length;
  const totalWidth = doorWidth + exitMarkers.length * 0.9;
  const requiredWidth = requiredExitWidth(metrics.capacity);
  const issuesOk = exitCount > 0 && totalWidth + 0.001 >= requiredWidth;
  checks.push({
    id: 'issues',
    label: 'Issues de secours',
    status: issuesOk ? 'ok' : 'bad',
    detail:
      exitCount === 0
        ? 'Aucune issue déclarée : ajoutez une porte dans Espace ou repérez une issue sur le plan.'
        : `${exitCount} issue${exitCount > 1 ? 's' : ''} · ${fmt(totalWidth)} m de passage pour ${fmt(requiredWidth)} m requis (effectif ${metrics.capacity}).`
  });

  // Dégagement devant les issues.
  const measuredDoors = metrics.doorClearances.filter((d) => d.meters !== null);
  if (metrics.doorClearances.length === 0) {
    checks.push({
      id: 'degagements',
      label: 'Dégagement des issues',
      status: 'bad',
      detail: 'Aucune entrée à contrôler.'
    });
  } else if (measuredDoors.length === 0) {
    checks.push({
      id: 'degagements',
      label: 'Dégagement des issues',
      status: 'ok',
      detail: 'Rien ne bloque les entrées.'
    });
  } else {
    const worst = measuredDoors.reduce((min, d) =>
      (d.meters as number) < (min.meters as number) ? d : min
    );
    const meters = worst.meters as number;
    const status: SafetyStatus =
      meters >= SAFETY_MIN_DOOR_CLEARANCE ? 'ok' : meters >= SAFETY_MIN_PASSAGE ? 'warn' : 'bad';
    checks.push({
      id: 'degagements',
      label: 'Dégagement des issues',
      status,
      detail: `${worst.label} : ${fmt(meters)} m libres${worst.nearest ? ` (${worst.nearest} à proximité)` : ''}.`
    });
  }

  // Passage le plus étroit entre deux éléments.
  const gap = metrics.narrowestGap;
  if (!gap) {
    checks.push({
      id: 'passage',
      label: 'Largeur de passage',
      status: 'ok',
      detail: 'Aucun passage étroit entre deux éléments.'
    });
  } else {
    const status: SafetyStatus =
      gap.meters >= SAFETY_GOOD_PASSAGE ? 'ok' : gap.meters >= SAFETY_MIN_PASSAGE ? 'warn' : 'bad';
    checks.push({
      id: 'passage',
      label: 'Largeur de passage',
      status,
      detail: `Passage le plus étroit : ${fmt(gap.meters)} m entre ${gap.a} et ${gap.b}.`
    });
  }

  // Extincteurs.
  const extCount = markers.filter((m) => m.kind === 'extinguisher').length;
  const extRec = recommendedExtinguishers(metrics.area);
  checks.push({
    id: 'extincteurs',
    label: 'Extincteurs',
    status: extCount >= extRec ? 'ok' : extCount === 0 ? 'bad' : 'warn',
    detail: `${extCount} extincteur${extCount > 1 ? 's' : ''} repéré${extCount > 1 ? 's' : ''} pour ${extRec} conseillé${extRec > 1 ? 's' : ''} (${fmt(metrics.area)} m²).`
  });

  // Poste de secours.
  const firstAid = markers.filter((m) => m.kind === 'firstaid').length;
  checks.push({
    id: 'secours',
    label: 'Poste de secours',
    status: firstAid > 0 ? 'ok' : 'warn',
    detail:
      firstAid > 0
        ? `${firstAid} poste${firstAid > 1 ? 's' : ''} de secours repéré${firstAid > 1 ? 's' : ''}.`
        : 'Aucun poste de secours repéré sur le plan.'
  });

  return checks;
}

/** Nombre de contrôles à reprendre (avertissements + alertes). */
export function safetySummary(checks: SafetyCheck[]): { ok: number; warn: number; bad: number } {
  return checks.reduce(
    (acc, c) => {
      acc[c.status] += 1;
      return acc;
    },
    { ok: 0, warn: 0, bad: 0 }
  );
}

/** Ratio d'occupation debout réglable (m² par personne) : 0,5 serré à 2 confortable. */
export const STANDING_RATIO_MIN = 0.5;
export const STANDING_RATIO_MAX = 2;
export const STANDING_RATIO_DEFAULT = 1.5;

export function normalizeStandingRatio(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return STANDING_RATIO_DEFAULT;
  return Math.round(Math.max(STANDING_RATIO_MIN, Math.min(STANDING_RATIO_MAX, n)) * 100) / 100;
}

export function capacityForArea(area: number, ratio: unknown = STANDING_RATIO_DEFAULT): number {
  const r = normalizeStandingRatio(ratio);
  if (!Number.isFinite(area) || area <= 0) return 0;
  return Math.floor(area / r);
}

/** Fiche sécurité exportable en CSV (séparateur point-virgule, lisible tableur). */
export function safetySheetCsv(
  checks: SafetyCheck[],
  meta: { projectName: string; date?: string; ratio?: number }
): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines: string[] = [];
  lines.push(esc('Fiche sécurité indicative'));
  lines.push([esc('Projet'), esc(meta.projectName || 'Espace')].join(';'));
  lines.push([esc('Date'), esc(meta.date ?? new Date().toISOString().slice(0, 10))].join(';'));
  lines.push([
    esc('Ratio debout (m²/personne)'),
    esc(String(normalizeStandingRatio(meta.ratio)))
  ].join(';'));
  lines.push('');
  lines.push([esc('Contrôle'), esc('Statut'), esc('Détail')].join(';'));
  for (const c of checks) {
    lines.push([esc(c.label), esc(c.status), esc(c.detail)].join(';'));
  }
  lines.push('');
  lines.push(
    esc(
      'Ordres de grandeur indicatifs à valider selon la réglementation locale du lieu. Ne remplace pas une étude de sécurité.'
    )
  );
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

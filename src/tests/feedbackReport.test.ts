import { describe, expect, it } from 'vitest';
import type { PanelRun, SpaceComment } from '../space/types';
import {
  buildFeedbackReport,
  commentReportTarget,
  feedbackReportFilename,
  wrapReportText
} from '../space/feedbackReport';

const RUNS = [
  {
    wall: 'n',
    panels: [{ id: 'pan-1' }, { id: 'pan-2' }, { id: 'pan-3' }]
  }
] as unknown as PanelRun[];

const anchored: SpaceComment = {
  id: 'c1',
  author: 'Awa',
  text: 'Remplacer le visuel par la photo du buffet',
  createdAt: '2026-12-29T10:00:00.000Z',
  target: {
    kind: 'panel',
    anchor: { panelId: 'pan-3', panelIndex: 3, wall: 'n', face: 'inner', u: 0.5, v: 0.5 }
  },
  resolved: false,
  capture: 'data:image/jpeg;base64,AAAA',
  replies: [
    { id: 'r1', author: 'Studio', text: 'Fait en version 3', createdAt: '2026-12-29T11:00:00.000Z' }
  ]
};

describe('récapitulatif PDF des retours (phase 6)', () => {
  it('localise une épingle sur son panneau et son mur', () => {
    expect(commentReportTarget(RUNS, anchored.target)).toBe('Panneau 3 · Fond · intérieur');
    expect(commentReportTarget(RUNS, { kind: 'general' })).toBe('Remarque générale');
  });

  it('construit le modèle complet : résumé, BAT, validations, votes, commentaires', () => {
    const model = buildFeedbackReport({
      projectName: 'Stand A',
      clientName: 'Client B',
      version: 3,
      publishedAt: '2026-12-29T09:00:00.000Z',
      bat: { approved: true, name: 'Awa', notes: 'RAS', approvedAt: '2026-12-29T12:00:00.000Z', version: 3 },
      comments: [anchored],
      validations: [
        { step: 'espace', author: 'Awa', validatedAt: '2026-12-29T10:30:00.000Z' },
        { step: 'habiller', author: 'Awa', validatedAt: '2026-12-29T10:40:00.000Z' }
      ],
      votes: [
        { variantId: 'va', author: 'Awa', createdAt: '2026-12-29T10:50:00.000Z' },
        { variantId: 'va', author: 'Kossi', createdAt: '2026-12-29T10:55:00.000Z' },
        { variantId: 'vb', author: 'Awa', createdAt: '2026-12-29T10:56:00.000Z' }
      ],
      variants: [
        { id: 'va', name: 'Variante A' },
        { id: 'vb', name: 'Variante B' }
      ],
      runs: RUNS,
      generatedAt: '2026-12-29T13:00:00.000Z'
    });
    expect(model.title).toBe('Stand A');
    expect(model.subtitle).toBe('Retours client · Client B');
    expect(model.comments).toHaveLength(1);
    expect(model.comments[0].target).toBe('Panneau 3 · Fond · intérieur');
    expect(model.comments[0].replies[0].author).toBe('Studio');
    expect(model.comments[0].capture).toContain('data:image/jpeg');
    expect(model.validations).toHaveLength(2);
    expect(model.votes).toEqual([
      { name: 'Variante A', count: 2, voters: 'Awa, Kossi' },
      { name: 'Variante B', count: 1, voters: 'Awa' }
    ]);
    expect(model.batLine).toContain('Bon à tirer validé par Awa');
    expect(model.batLine).toContain('RAS');
    expect(model.summary.find((r) => r.label === 'Commentaires')?.value).toBe('1 (1 à traiter)');
    expect(model.summary.find((r) => r.label === 'Étapes validées')?.value).toBe('2 / 4');
  });

  it('découpe les textes en lignes bornées', () => {
    const lines = wrapReportText('Bonjour, merci de remplacer le visuel du panneau par la nouvelle photo.', 24);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(24);
    expect(lines.join(' ')).toContain('nouvelle photo');
    expect(wrapReportText('', 20)).toEqual(['']);
    expect(wrapReportText('mot-très-long-sans-espace', 8).every((l) => l.length <= 8)).toBe(true);
  });

  it('nomme le fichier PDF avec le projet et la date', () => {
    expect(feedbackReportFilename('Stand Élégance', '2026-12-29T13:00:00.000Z')).toBe(
      'retours-stand-elegance-2026-12-29.pdf'
    );
    expect(feedbackReportFilename('', '2026-12-29T13:00:00.000Z')).toBe('retours-espace-2026-12-29.pdf');
  });
});

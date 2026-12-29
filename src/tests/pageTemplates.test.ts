import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_TEMPLATE_VALUES,
  MAX_SAVED_TEMPLATES,
  PAGE_TEMPLATES,
  buildSummaryEntries,
  deletePageTemplate,
  loadSavedPageTemplates,
  renderPageTemplateSvg,
  sanitizeTemplateValues,
  savePageTemplate,
  svgToDataUrl,
  templateImageSlots,
  updateSummaryPages,
  wrapText
} from '../print/pageTemplates';
import { renumberPageSlots } from '../print/state/pageSlots';
import { PageSlot } from '../types';

class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return Array.from(this.map.keys())[i] ?? null;
  }
  getItem(k: string) {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v));
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
}

const storage = new MemoryStorage();

beforeEach(() => {
  storage.clear();
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true
  });
});

function page(index: number, extra: Partial<PageSlot> = {}): PageSlot {
  return {
    index,
    label: `Page ${index}`,
    sublabel: `Feuille 1 • Recto`,
    imageUrl: null,
    side: 'page-right',
    ...extra
  };
}

describe('modèles de pages', () => {
  it('propose sept modèles avec leurs champs et nettoie les valeurs', () => {
    expect(PAGE_TEMPLATES.map((t) => t.id)).toEqual([
      'cover',
      'section',
      'text',
      'quote',
      'grid',
      'contact',
      'summary'
    ]);
    const clean = sanitizeTemplateValues('cover', {
      title: 'Titre',
      accent: 'pas une couleur',
      tone: 'fluo',
      footer: 'x'.repeat(200)
    });
    expect(clean.title).toBe('Titre');
    expect(clean.accent).toBe(DEFAULT_TEMPLATE_VALUES.cover.accent);
    expect(clean.tone).toBe(DEFAULT_TEMPLATE_VALUES.cover.tone);
    expect(clean.footer).toHaveLength(60);
    expect(clean.body).toBe(DEFAULT_TEMPLATE_VALUES.cover.body);
    expect(sanitizeTemplateValues('text', { accent: '#ABC123' }).accent).toBe('#abc123');
  });

  it('découpe les textes en lignes et échappe le XML', () => {
    expect(wrapText('un deux trois quatre', 8)).toEqual(['un deux', 'trois', 'quatre']);
    expect(wrapText('a\n\nb', 10)).toEqual(['a', '', 'b']);
    const svg = renderPageTemplateSvg(
      'cover',
      { ...DEFAULT_TEMPLATE_VALUES.cover, title: 'Titre <&> "guillemets"' },
      'a5'
    );
    expect(svg).toContain('&lt;&amp;&gt;');
    expect(svg).not.toContain('Titre <&>');
  });

  it('rend chaque modèle en SVG aux dimensions réelles du format', () => {
    const a5 = renderPageTemplateSvg('cover', DEFAULT_TEMPLATE_VALUES.cover, 'a5');
    expect(a5.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="148mm" height="210mm"')).toBe(true);
    expect(a5).toContain('viewBox="0 0 1000 1419"');
    expect(a5).toContain('MARQUE');
    const square = renderPageTemplateSvg('section', DEFAULT_TEMPLATE_VALUES.section, 'square');
    expect(square).toContain('width="150mm" height="150mm"');
    expect(square).toContain('viewBox="0 0 1000 1000"');
    expect(square).toContain('Section 01');
    expect(square).toContain('TITRE DE LA SECTION');
    const text = renderPageTemplateSvg('text', DEFAULT_TEMPLATE_VALUES.text, 'a4');
    expect(text).toContain('Écrivez ici votre texte.');
    const quote = renderPageTemplateSvg('quote', DEFAULT_TEMPLATE_VALUES.quote, 'a5');
    expect(quote).toContain('citation qui marque');
    const grid = renderPageTemplateSvg('grid', DEFAULT_TEMPLATE_VALUES.grid, 'a5');
    expect(grid).toContain('1 à 4 images');
    const contact = renderPageTemplateSvg('contact', DEFAULT_TEMPLATE_VALUES.contact, 'a5');
    expect(contact).toContain('bonjour@exemple.fr');
    expect(svgToDataUrl(a5).startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
  });

  it('place les cadres d’images selon le modèle', () => {
    expect(templateImageSlots(undefined, 1)[0]).toEqual({ x: 0, y: 0, w: 1, h: 1 });
    const cover = templateImageSlots('cover', 1);
    expect(cover[0].h).toBeCloseTo(0.58, 5);
    const coverTwo = templateImageSlots('cover', 2);
    expect(coverTwo[0].h).toBeCloseTo(0.58, 5);
    expect(coverTwo[0].w).toBeCloseTo(0.49, 5);
    const grid = templateImageSlots('grid', 4);
    expect(grid[0].x).toBeCloseTo(0.06, 5);
    expect(grid[3].x).toBeCloseTo(0.06 + 0.88 * 0.51, 5);
  });

  it('construit le sommaire à partir des titres et le met à jour', () => {
    const pages = [
      page(1, { title: 'Édito', template: { layoutId: 'cover', values: DEFAULT_TEMPLATE_VALUES.cover } }),
      page(2),
      page(3, { title: 'Les coulisses', template: { layoutId: 'section', values: DEFAULT_TEMPLATE_VALUES.section } }),
      page(4, {
        title: 'Sommaire',
        template: { layoutId: 'summary', values: DEFAULT_TEMPLATE_VALUES.summary }
      })
    ];
    const entries = buildSummaryEntries(pages);
    expect(entries.map((e) => [e.page, e.title])).toEqual([
      [1, 'Édito'],
      [3, 'Les coulisses']
    ]);
    const updated = updateSummaryPages(pages, 'a5');
    expect(updated).not.toBe(pages);
    const summary = updated[3];
    expect(summary.imageUrl?.startsWith('data:image/svg+xml')).toBe(true);
    const decoded = decodeURIComponent(summary.imageUrl!.split(',')[1]);
    expect(decoded).toContain('Édito');
    expect(decoded).toContain('Les coulisses');
    expect(decoded).toContain('>01<');
    // Stable : rappeler la mise à jour ne change plus rien.
    expect(updateSummaryPages(updated, 'a5')).toBe(updated);
    // Changer un titre régénère le sommaire.
    const renamed = updated.map((p, i) => (i === 1 ? { ...p, title: 'Nouveau titre' } : p));
    const regenerated = updateSummaryPages(renamed, 'a5');
    expect(regenerated[3].imageUrl).not.toBe(summary.imageUrl);
    expect(decodeURIComponent(regenerated[3].imageUrl!.split(',')[1])).toContain('Nouveau titre');
  });

  it('enregistre, plafonne et supprime les modèles personnalisés', () => {
    expect(loadSavedPageTemplates()).toEqual([]);
    let list = savePageTemplate({
      name: 'Mon édito',
      layoutId: 'text',
      values: { ...DEFAULT_TEMPLATE_VALUES.text, title: 'Édito de janvier' }
    });
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Mon édito');
    expect(list[0].values.title).toBe('Édito de janvier');
    expect(loadSavedPageTemplates()[0].id).toBe(list[0].id);
    for (let i = 0; i < MAX_SAVED_TEMPLATES + 4; i += 1) {
      list = savePageTemplate({ name: `Modèle ${i}`, layoutId: 'text', values: {} });
    }
    expect(list).toHaveLength(MAX_SAVED_TEMPLATES);
    deletePageTemplate(list[0].id);
    expect(loadSavedPageTemplates()).toHaveLength(MAX_SAVED_TEMPLATES - 1);
    storage.setItem('mockz-print-templates-v1', 'pas du json');
    expect(loadSavedPageTemplates()).toEqual([]);
  });
});

describe('renumérotation des pages (réorganisation)', () => {
  it('conserve tout le contenu et recalcule index, libellés et côtés', () => {
    const pages = [
      page(1, { title: 'Couv', imageUrl: 'data:x', template: { layoutId: 'cover', values: DEFAULT_TEMPLATE_VALUES.cover } }),
      page(2, {
        title: 'Photos',
        imageUrl: 'data:y',
        images: [
          {
            id: 'i1',
            url: 'data:y',
            fit: 'contain',
            zoom: 1.5,
            offsetX: 0.1,
            offsetY: 0,
            rotation: 0,
            brightness: 1,
            contrast: 1,
            saturation: 1
          }
        ]
      }),
      page(3),
      page(4)
    ];
    const moved = renumberPageSlots([pages[1], pages[0], pages[2], pages[3]]);
    expect(moved.map((p) => p.index)).toEqual([1, 2, 3, 4]);
    expect(moved[0].title).toBe('Photos');
    expect(moved[0].images).toHaveLength(1);
    expect(moved[0].label).toBe('1ère de Couverture');
    expect(moved[0].side).toBe('cover-front');
    expect(moved[1].title).toBe('Couv');
    expect(moved[1].label).toBe('2ème de Couverture');
    expect(moved[1].template?.layoutId).toBe('cover');
    expect(moved[3].side).toBe('cover-back');
  });
});

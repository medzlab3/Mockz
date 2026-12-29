import { beforeEach, describe, expect, it } from 'vitest';
import {
  BAT_HISTORY_LIMIT,
  batEntryLabel,
  batHistoryKey,
  hashPages,
  isBatOutdated,
  loadBatHistory,
  normalizeBatHistory,
  recordBatApproval,
  saveBatHistory
} from '../print/batHistory';
import { BATApproval, PageSlot } from '../types';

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

function pages(extra: Partial<PageSlot> = {}): PageSlot[] {
  return [1, 2, 3, 4].map((i) => ({
    index: i,
    label: `Page ${i}`,
    sublabel: 'Feuille 1',
    imageUrl: `data:image/png;base64,page-${i}`,
    side: i === 1 ? 'cover-front' : i === 4 ? 'cover-back' : 'page-right',
    ...extra
  }));
}

function approval(over: Partial<BATApproval> = {}): BATApproval {
  return {
    approved: true,
    approvedAt: '2026-12-29T10:00:00.000Z',
    clientName: 'Client Test',
    format: 'a5',
    coverPaperWeight: 350,
    coverPaperFinish: 'matte',
    insidePaperWeight: 120,
    insidePaperFinish: 'matte',
    pageCount: 4,
    batReference: 'BAT-TEST',
    ...over
  };
}

describe('historique des BAT', () => {
  it('empreinte les pages (stable, sensible au contenu)', () => {
    const base = hashPages(pages());
    expect(base).toMatch(/^[0-9a-f]{8}$/);
    expect(hashPages(pages())).toBe(base);
    const renamed = pages();
    renamed[1].title = 'Nouveau titre';
    expect(hashPages(renamed)).not.toBe(base);
    const resized = pages();
    resized[0].imageUrl = 'data:image/png;base64,autre-visuel';
    expect(hashPages(resized)).not.toBe(base);
    const withImages = pages();
    withImages[0].images = [
      {
        id: 'i1',
        url: 'data:x',
        fit: 'cover',
        zoom: 1.2,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        brightness: 1,
        contrast: 1,
        saturation: 1
      }
    ];
    expect(hashPages(withImages)).not.toBe(base);
  });

  it('numérote les validations (révision) et fige l’empreinte de la maquette', () => {
    const p = pages();
    const first = recordBatApproval([], approval(), p);
    expect(first.entry.revision).toBe(1);
    expect(first.entry.pagesHash).toBe(hashPages(p));
    expect(first.history).toHaveLength(1);
    const second = recordBatApproval(first.history, approval({ batReference: 'BAT-2' }), p);
    expect(second.entry.revision).toBe(2);
    expect(second.history.map((h) => h.revision)).toEqual([2, 1]);
    expect(second.history[0].batReference).toBe('BAT-2');
  });

  it('détecte un BAT dépassé quand la maquette change', () => {
    const p = pages();
    const { entry } = recordBatApproval([], approval(), p);
    expect(isBatOutdated(entry, p)).toBe(false);
    const changed = pages();
    changed[2].title = 'Modifiée';
    expect(isBatOutdated(entry, changed)).toBe(true);
    expect(isBatOutdated(approval(), p)).toBe(false); // ancien BAT sans empreinte
    expect(isBatOutdated(null, p)).toBe(false);
  });

  it('enregistre et relit l’historique (plafonné) et normalise les entrées invalides', () => {
    expect(loadBatHistory('prj-x')).toEqual([]);
    const p = pages();
    let history = Array.from({ length: BAT_HISTORY_LIMIT + 2 }, (_, i) =>
      approval({ batReference: `B-${i}` })
    );
    const rec = recordBatApproval(history, approval({ batReference: 'DERNIER' }), p);
    expect(rec.history).toHaveLength(BAT_HISTORY_LIMIT);
    expect(rec.history[0].batReference).toBe('DERNIER');
    saveBatHistory('prj-x', rec.history);
    const back = loadBatHistory('prj-x');
    expect(back).toHaveLength(BAT_HISTORY_LIMIT);
    expect(back[0].revision).toBeGreaterThan(0);
    expect(normalizeBatHistory([null, { foo: 1 }, approval(), 'x'])).toHaveLength(1);
    expect(normalizeBatHistory('nope')).toEqual([]);
    storage.setItem(batHistoryKey('prj-x'), '???');
    expect(loadBatHistory('prj-x')).toEqual([]);
    saveBatHistory('prj-x', []);
    expect(storage.getItem(batHistoryKey('prj-x'))).toBeNull();
  });

  it('produit un libellé lisible (version + date)', () => {
    const label = batEntryLabel(approval({ revision: 3, approvedAt: '2026-12-29T10:00:00.000Z' }));
    expect(label).toContain('Version 3');
    expect(label.length).toBeGreaterThan(10);
  });
});

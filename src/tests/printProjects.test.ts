import { beforeEach, describe, expect, it } from 'vitest';
import { BookSettings, PageSlot } from '../types';
import {
  createPrintProject,
  deletePrintProject,
  duplicatePrintProject,
  listPrintProjects,
  loadPrintMeta,
  readPrintProject,
  renamePrintProject,
  writePrintProjectLocal
} from '../print/state/printProjects';
import {
  buildPrintBundle,
  importPrintBundle,
  PRINT_BUNDLE_FORMAT,
  printBundleFilename
} from '../print/state/printFiles';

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

const SETTINGS: BookSettings = {
  format: 'a5',
  pageCount: 4,
  openAngle: 0,
  currentSpread: 0,
  coverPaperWeight: 350,
  coverPaperFinish: 'matte',
  insidePaperWeight: 120,
  insidePaperFinish: 'matte',
  autoRotate: false,
  roughness: 0.75,
  metalness: 0.02,
  showShadows: true,
  backgroundTheme: 'studio'
};

const pagesFixture = (): PageSlot[] =>
  [1, 2, 3, 4].map((i) => ({
    index: i,
    label: `Page ${i}`,
    sublabel: '',
    imageUrl: `data:image/png;base64,AAAA${i}`,
    side: (i === 1 ? 'cover-front' : i === 2 ? 'inside-left' : i === 3 ? 'inside-right' : 'cover-back') as PageSlot['side']
  }));

describe('multi-projets Mockz Print', () => {
  it('crée, écrit, liste, renomme, duplique et supprime un projet Print', () => {
    const meta = createPrintProject('Livret Orange', 'Orange Togo');
    expect(meta.name).toBe('Livret Orange');
    let list = listPrintProjects();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: meta.id, name: 'Livret Orange', clientName: 'Orange Togo' });

    writePrintProjectLocal(meta.id, {
      settings: SETTINGS,
      pages: pagesFixture(),
      comments: [
        {
          id: 'c1',
          pageIndex: 1,
          author: 'Client',
          text: 'Changer le titre',
          createdAt: new Date().toISOString(),
          resolved: false
        }
      ],
      batApproval: {
        approved: true,
        approvedAt: new Date().toISOString(),
        clientName: 'Orange',
        format: 'a5',
        coverPaperWeight: 350,
        coverPaperFinish: 'matte',
        insidePaperWeight: 120,
        insidePaperFinish: 'matte',
        pageCount: 4
      }
    });
    const project = readPrintProject(meta.id);
    expect(project?.settings.format).toBe('a5');
    expect(project?.pages).toHaveLength(4);
    expect(project?.comments).toHaveLength(1);
    list = listPrintProjects();
    expect(list.find((p) => p.id === meta.id)?.commentsCount).toBe(1);
    expect(list.find((p) => p.id === meta.id)?.batApproved).toBe(true);

    renamePrintProject(meta.id, 'Livret Orange — v2', 'Orange');
    expect(loadPrintMeta(meta.id).name).toBe('Livret Orange — v2');

    const copyId = duplicatePrintProject(meta.id);
    expect(copyId).toBeTruthy();
    const copy = readPrintProject(copyId!);
    expect(loadPrintMeta(copyId!).name).toBe('Livret Orange — v2 (copie)');
    expect(copy?.pages).toHaveLength(4);
    expect(copy?.comments).toEqual([]);
    expect(copy?.batApproval).toBeNull();

    deletePrintProject(meta.id);
    expect(readPrintProject(meta.id)).toBeNull();
    expect(listPrintProjects().find((p) => p.id === meta.id)).toBeUndefined();
    expect(listPrintProjects().find((p) => p.id === copyId)).toBeDefined();
  });

  it('redécouvre un ancien projet Print sans méta ni index', () => {
    localStorage.setItem('mockz_settings_prj-old', JSON.stringify(SETTINGS));
    localStorage.setItem('mockz_pages_prj-old', JSON.stringify(pagesFixture()));
    const list = listPrintProjects();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('prj-old');
    expect(list[0].pageCount).toBe(4);
  });

  it('exporte puis importe un bundle Print complet sous un nouvel id', () => {
    const meta = createPrintProject('Faire-part gala', 'Client Gala');
    writePrintProjectLocal(meta.id, {
      settings: SETTINGS,
      pages: pagesFixture(),
      comments: [],
      batApproval: null
    });
    const bundle = buildPrintBundle(meta.id);
    expect(bundle.format).toBe(PRINT_BUNDLE_FORMAT);
    expect(bundle.project.pages).toHaveLength(4);
    expect(printBundleFilename(bundle.project.name || '')).toBe('mockz-print-faire-part-gala.json');

    const imported = importPrintBundle(JSON.stringify(bundle));
    expect(imported.id).not.toBe(meta.id);
    expect(imported.name).toBe('Faire-part gala');
    const restored = readPrintProject(imported.id);
    expect(restored?.pages[0].imageUrl).toContain('data:image/png');
    expect(loadPrintMeta(imported.id).name).toBe('Faire-part gala');
  });

  it('refuse les fichiers Print invalides', () => {
    expect(() => importPrintBundle('xx')).toThrow(/illisible/i);
    expect(() => importPrintBundle(JSON.stringify({ format: 'autre' }))).toThrow(
      /pas une sauvegarde Mockz Print/i
    );
    expect(() =>
      importPrintBundle(JSON.stringify({ format: PRINT_BUNDLE_FORMAT, version: 1, project: {} }))
    ).toThrow(/projet Print valide/i);
  });
});

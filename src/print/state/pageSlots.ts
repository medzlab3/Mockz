import { PageSlot } from '../../types';

/**
 * Pages d'un livret vierge : mêmes libellés et côtés que l'éditeur Print,
 * sans visuel. Utilisé pour initialiser un nouveau projet et à chaque
 * changement du nombre de volets.
 */
export function generatePageSlots(count: number): PageSlot[] {
  const slots: PageSlot[] = [];
  for (let i = 1; i <= count; i++) {
    const sheetNum = Math.ceil(i / 2);
    const isRecto = i % 2 === 1;

    let label = `Page ${i}`;
    let sublabel = `Feuille ${sheetNum} • ${isRecto ? 'Recto' : 'Verso'}`;
    let side: PageSlot['side'] = isRecto ? 'page-right' : 'page-left';

    if (i === 1) {
      label = '1ère de Couverture';
      sublabel = 'Feuille 1 • Recto (Face avant)';
      side = 'cover-front';
    } else if (i === 2) {
      label = '2ème de Couverture';
      sublabel = 'Feuille 1 • Verso (Intérieur gauche)';
      side = 'inside-left';
    } else if (count === 4 && i === 3) {
      label = 'Intérieur Droite';
      sublabel = 'Feuille 2 • Recto (Page droite)';
      side = 'inside-right';
    } else if (i === count - 1 && count > 4) {
      label = '3ème de Couverture';
      sublabel = `Feuille ${sheetNum} • Recto (Intérieur dos)`;
      side = 'page-left';
    } else if (i === count) {
      label = '4ème de Couverture (Dos)';
      sublabel = `Feuille ${sheetNum} • Verso (Face arrière)`;
      side = 'cover-back';
    }

    slots.push({
      index: i,
      label,
      sublabel,
      imageUrl: null,
      side,
    });
  }
  return slots;
}

/**
 * Re-numérote les pages après un réordonnancement, un ajout ou une
 * suppression : index, libellé, sous-libellé et côté sont recalculés d'après
 * la position, tout le reste de la page (visuel, titre, images, modèle) est
 * conservé.
 */
export function renumberPageSlots(pages: PageSlot[]): PageSlot[] {
  const fresh = generatePageSlots(pages.length);
  return pages.map((item, idx) => {
    const slot = fresh[idx];
    return {
      ...item,
      index: slot.index,
      label: slot.label,
      sublabel: slot.sublabel,
      side: slot.side
    };
  });
}

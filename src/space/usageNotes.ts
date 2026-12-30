// Notes d'usage affichées une seule fois à l'ouverture de certains panneaux.
export type UsageNoteId = 'layers' | 'brand' | 'reuse' | 'versions';

export const USAGE_NOTES: Record<UsageNoteId, { title: string; text: string }> = {
  layers: {
    title: 'Calques',
    text: 'Masquez ou verrouillez une famille entière d’éléments, renommez les calques (✎) et réordonnez-les (↑ ↓) ; l’option en bas masque les figurants à l’export d’image.'
  },
  brand: {
    title: 'Charte de marque',
    text: 'Définissez la palette, le logo et les polices de l’espace, vérifiez les contrastes AA/AAA puis appliquez la charte à la sélection ou à tout l’espace.'
  },
  reuse: {
    title: 'Réutiliser',
    text: 'Copiez la sélection ou toute la scène pour la coller dans un autre projet ; enregistrez aussi vos aménagements comme modèles réutilisables ou exportables.'
  },
  versions: {
    title: 'Versions',
    text: 'Enregistrez une version avant une modification importante (ou ⌘S dans la scène), verrouillez-la, comparez-la au projet actuel ou exportez le projet en fichier .mockz.'
  }
};

const NOTE_PREFIX = 'mockz_space_note_';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function hasSeenUsageNote(id: UsageNoteId, storage?: StorageLike | null): boolean {
  try {
    const st = storage ?? defaultStorage();
    return st?.getItem(`${NOTE_PREFIX}${id}`) === '1';
  } catch {
    return false;
  }
}

export function markUsageNoteSeen(id: UsageNoteId, storage?: StorageLike | null): void {
  try {
    const st = storage ?? defaultStorage();
    st?.setItem(`${NOTE_PREFIX}${id}`, '1');
  } catch {
    /* ignore */
  }
}

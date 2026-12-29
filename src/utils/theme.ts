// ─────────────────────────────────────────────────────────────
//  Thème de l'interface : sombre (défaut) ou clair.
//  Appliqué via data-theme sur <html>, surchargé en CSS.
// ─────────────────────────────────────────────────────────────

export type ThemeMode = 'dark' | 'light';

export const THEME_KEY = 'mockz_theme';

export function normalizeTheme(raw: unknown): ThemeMode {
  return raw === 'light' ? 'light' : 'dark';
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function readTheme(storage?: StorageLike | null): ThemeMode {
  try {
    const st = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    return normalizeTheme(st?.getItem(THEME_KEY));
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: ThemeMode, storage?: StorageLike | null): void {
  try {
    const st = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    st?.setItem(THEME_KEY, normalizeTheme(theme));
  } catch {
    /* ignore */
  }
}

export function applyTheme(theme: ThemeMode, root?: HTMLElement | null): void {
  const el = root ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (el) el.dataset.theme = normalizeTheme(theme);
}

export function themeLabel(theme: ThemeMode): string {
  return theme === 'light' ? 'Passer en thème sombre' : 'Passer en thème clair';
}

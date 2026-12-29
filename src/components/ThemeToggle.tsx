import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { applyTheme, readTheme, saveTheme, themeLabel, ThemeMode } from '../utils/theme';

/** Bascule thème sombre / thème clair (mémorisée sur l'appareil). */
export const ThemeToggle: React.FC<{ className?: string }> = ({ className }) => {
  const [theme, setTheme] = useState<ThemeMode>(() => readTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggle = () => {
    const next: ThemeMode = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    saveTheme(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={themeLabel(theme)}
      aria-label={themeLabel(theme)}
      aria-pressed={theme === 'light'}
      className={
        className ??
        'flex h-8 w-8 items-center justify-center rounded-lg border border-dark-700/70 text-dark-300 transition-colors hover:border-gold-400/50 hover:text-gold-400'
      }
    >
      {theme === 'light' ? (
        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </button>
  );
};

export default ThemeToggle;

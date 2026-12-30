import React, { useState } from 'react';
import { getLang, setLang, type Lang } from '../i18n';

interface LanguageToggleProps {
  className?: string;
}

/** Bascule FR / EN de toute l'interface (studio, tableau de bord, Print). */
export const LanguageToggle: React.FC<LanguageToggleProps> = ({ className }) => {
  const [lang, setLangState] = useState<Lang>(() => getLang());
  const next: Lang = lang === 'fr' ? 'en' : 'fr';
  const toggle = () => {
    setLang(next);
    setLangState(next);
    document.documentElement.lang = next;
    window.dispatchEvent(new CustomEvent('mockz:lang', { detail: next }));
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className={className}
      title={next === 'en' ? 'Switch interface to English' : 'Passer l’interface en français'}
      aria-label={next === 'en' ? 'Switch to English' : 'Passer en français'}
      aria-pressed={lang === 'en'}
    >
      <span className="text-[10px] font-bold tracking-wide">{lang === 'fr' ? 'EN' : 'FR'}</span>
    </button>
  );
};

export default LanguageToggle;

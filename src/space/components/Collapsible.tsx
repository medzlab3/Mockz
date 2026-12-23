import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleProps {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  /** Mode contrôlé : si défini, le parent gère l'ouverture (accordéon exclusif). */
  open?: boolean;
  onToggle?: () => void;
  children: React.ReactNode;
  className?: string;
}

/**
 * Section repliable : carte discrète quand fermée, clairement surlignée
 * (bordure + en-tête or + barre latérale) quand ouverte pour savoir où l'on est.
 */
export const Collapsible: React.FC<CollapsibleProps> = ({
  title,
  summary,
  defaultOpen = false,
  open,
  onToggle,
  children,
  className = ''
}) => {
  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const contentId = useId();
  const controlled = open !== undefined;
  const isOpen = controlled ? open : innerOpen;

  const handleToggle = () => {
    if (controlled) onToggle?.();
    else setInnerOpen((o) => !o);
  };

  return (
    <section
      className={`overflow-hidden rounded-xl border transition-colors duration-200 ${
        isOpen
          ? 'border-gold-400/45 bg-dark-900/55'
          : 'border-dark-800/80 bg-dark-950/35 hover:border-dark-600'
      } ${className}`}
    >
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className={`group relative flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors ${
          isOpen ? 'bg-gold-400/[0.08]' : 'hover:bg-dark-900/70'
        }`}
      >
        {isOpen && (
          <span
            aria-hidden="true"
            className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-gold-400"
          />
        )}
        <span className="min-w-0 flex-1">
          <span
            className={`block text-[11px] font-bold uppercase tracking-[0.11em] transition-colors ${
              isOpen ? 'text-gold-300' : 'text-dark-200 group-hover:text-dark-50'
            }`}
          >
            {title}
          </span>
          {summary && !isOpen && (
            <span className="mt-0.5 block truncate text-[10px] font-normal normal-case tracking-normal text-dark-400">
              {summary}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 flex-shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-gold-400' : 'text-dark-400 group-hover:text-dark-200'
          }`}
        />
      </button>
      {isOpen && (
        <div id={contentId} className="border-t border-gold-400/15 px-3 pb-3.5 pt-3">
          {children}
        </div>
      )}
    </section>
  );
};

export default Collapsible;

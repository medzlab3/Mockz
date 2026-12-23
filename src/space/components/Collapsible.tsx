import React, { useState } from 'react';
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

/** Section repliable compacte : moins de scroll, résumé visible une fois fermée. */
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
  const controlled = open !== undefined;
  const isOpen = controlled ? open : innerOpen;

  const handleToggle = () => {
    if (controlled) onToggle?.();
    else setInnerOpen((o) => !o);
  };

  return (
    <div className={`rounded-2xl border border-dark-700/50 bg-dark-950/25 ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left transition-colors hover:bg-dark-800/30"
      >
        <span className="min-w-0">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-dark-200">
            {title}
          </span>
          {summary && !isOpen && (
            <span className="mt-0.5 block truncate text-[10px] font-normal text-dark-500">
              {summary}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 flex-shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-gold-400' : 'text-dark-400'
          }`}
        />
      </button>
      {isOpen && <div className="border-t border-dark-800/70 px-3.5 py-3.5">{children}</div>}
    </div>
  );
};

export default Collapsible;

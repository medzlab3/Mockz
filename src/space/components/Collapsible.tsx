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
 * Section repliable courbe : carte discrète quand fermée, bordure or douce
 * quand ouverte. Un seul volet ouvert par groupe (voir les parents).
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
    <section className={`mz-collapsible ${isOpen ? 'is-open' : ''} ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className="mz-collapsible-head"
      >
        <span className="min-w-0 flex-1">
          <span className="mz-collapsible-title">{title}</span>
          {summary && !isOpen && <span className="mz-collapsible-summary">{summary}</span>}
        </span>
        <span className="mz-collapsible-chevron" aria-hidden="true">
          <ChevronDown />
        </span>
      </button>
      {isOpen && (
        <div id={contentId} className="mz-collapsible-body">
          {children}
        </div>
      )}
    </section>
  );
};

export default Collapsible;

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleProps {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}

/** Section repliable compacte : moins de scroll, résumé visible une fois fermée. */
export const Collapsible: React.FC<CollapsibleProps> = ({
  title,
  summary,
  defaultOpen = false,
  children,
  className = ''
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`rounded-2xl border border-dark-700/50 bg-dark-950/25 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left transition-colors hover:bg-dark-800/30"
      >
        <span className="min-w-0">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-dark-200">
            {title}
          </span>
          {summary && !open && (
            <span className="mt-0.5 block truncate text-[10px] font-normal text-dark-500">
              {summary}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 flex-shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-gold-400' : 'text-dark-400'
          }`}
        />
      </button>
      {open && <div className="border-t border-dark-800/70 px-3.5 py-3.5">{children}</div>}
    </div>
  );
};

export default Collapsible;

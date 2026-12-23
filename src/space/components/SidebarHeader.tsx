import React from 'react';

interface SidebarHeaderProps {
  eyebrow: string;
  title: string;
  /** Compteur ou méta discret affiché à côté du titre (ex. « 17 ») */
  meta?: string;
  description?: string;
  action?: React.ReactNode;
}

/** En-tête standardisé des panneaux de la barre latérale. */
export const SidebarHeader: React.FC<SidebarHeaderProps> = ({
  eyebrow,
  title,
  meta,
  description,
  action
}) => (
  <div className="border-b border-dark-800/80 px-5 pb-4 pt-4">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-gold-400">
          {eyebrow}
        </span>
        <div className="mt-1 flex items-baseline gap-2">
          <h2 className="truncate text-[17px] font-bold leading-tight tracking-tight text-dark-50">
            {title}
          </h2>
          {meta && (
            <span className="flex-shrink-0 font-mono text-[10px] font-semibold text-dark-400">
              {meta}
            </span>
          )}
        </div>
      </div>
      {action && <div className="flex flex-shrink-0 items-center gap-1.5">{action}</div>}
    </div>
    {description && (
      <p className="mt-1.5 text-[11px] leading-relaxed text-dark-400">{description}</p>
    )}
  </div>
);

export default SidebarHeader;

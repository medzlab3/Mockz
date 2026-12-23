import React from 'react';

interface SidebarHeaderProps {
  eyebrow: string;
  title: string;
  /** Compteur ou méta discret affiché à côté du titre (ex. « 17 ») */
  meta?: string;
  description?: string;
  action?: React.ReactNode;
}

/** En-tête standardisé des panneaux de l'inspecteur. */
export const SidebarHeader: React.FC<SidebarHeaderProps> = ({
  eyebrow,
  title,
  meta,
  description,
  action
}) => (
  <div className="mz-side-head">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <span className="mz-eyebrow">{eyebrow}</span>
        <div className="mz-side-title-row">
          <h2 className="mz-side-title">{title}</h2>
          {meta && <span className="mz-side-meta">{meta}</span>}
        </div>
      </div>
      {action && <div className="mz-side-action">{action}</div>}
    </div>
    {description && <p className="mz-side-desc">{description}</p>}
  </div>
);

export default SidebarHeader;

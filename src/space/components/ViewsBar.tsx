import React from 'react';
import {
  Bookmark,
  BookmarkPlus,
  Box,
  Building2,
  DoorOpen,
  LayoutGrid,
  RotateCcw,
  X
} from 'lucide-react';
import { StudioView, ViewKind } from '../geometry/views';
import { SavedView } from '../types';

interface ViewsBarProps {
  active: StudioView;
  onChange: (kind: ViewKind) => void;
  /** Vues enregistrées par le concepteur */
  savedViews?: SavedView[];
  onApplySaved?: (view: SavedView) => void;
  onDeleteSaved?: (id: string) => void;
  /** Enregistre la pose actuelle de la caméra comme nouvelle vue */
  onSaveCurrent?: () => void;
}

const ITEMS: Array<{
  kind: ViewKind;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { kind: 'top', label: 'Haut', icon: LayoutGrid },
  { kind: 'face', label: 'Face', icon: Building2 },
  { kind: 'entrance', label: 'Entrée', icon: DoorOpen },
  { kind: 'back', label: 'Dos', icon: RotateCcw },
  { kind: 'perspective', label: 'Perspective', icon: Box }
];

export const ViewsBar: React.FC<ViewsBarProps> = ({
  active,
  onChange,
  savedViews = [],
  onApplySaved,
  onDeleteSaved,
  onSaveCurrent
}) => {
  return (
    <div
      className="custom-scrollbar pointer-events-auto flex max-w-[calc(100vw-16px)] items-center gap-1 overflow-x-auto rounded-2xl border border-dark-700/70 bg-dark-900/85 p-1 shadow-2xl shadow-black/40 backdrop-blur-xl sm:max-w-[calc(100vw-32px)]"
      role="toolbar"
      aria-label="Vues de la pièce"
    >
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = active === item.kind;
        return (
          <button
            key={item.kind}
            type="button"
            onClick={() => onChange(item.kind)}
            title={`Vue ${item.label}`}
            aria-pressed={isActive}
            className={`flex flex-shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold transition-all active:scale-95 sm:px-3 sm:text-xs ${
              isActive
                ? 'bg-gold-400 text-dark-950 shadow-lg shadow-gold-500/20'
                : 'text-dark-300 hover:bg-dark-800 hover:text-gold-400'
            }`}
          >
            <Icon className="h-3.5 w-3.5 flex-shrink-0" />
            <span className="hidden sm:inline">{item.label}</span>
          </button>
        );
      })}

      {/* Vues enregistrées */}
      {(savedViews.length > 0 || onSaveCurrent) && (
        <span className="mx-0.5 h-5 w-px flex-shrink-0 bg-dark-700/70" />
      )}
      {savedViews.map((view) => (
        <div
          key={view.id}
          className="flex flex-shrink-0 items-center rounded-xl bg-dark-800/70 text-dark-300"
        >
          <button
            type="button"
            onClick={() => onApplySaved?.(view)}
            title={`Vue enregistrée : ${view.name}`}
            className="flex items-center gap-1 rounded-l-xl px-2 py-2 text-[11px] font-semibold transition-colors hover:text-gold-400"
          >
            <Bookmark className="h-3 w-3 flex-shrink-0 text-gold-400/80" />
            <span className="max-w-[84px] truncate">{view.name}</span>
          </button>
          {onDeleteSaved && (
            <button
              type="button"
              onClick={() => onDeleteSaved(view.id)}
              title={`Supprimer la vue « ${view.name} »`}
              aria-label={`Supprimer la vue ${view.name}`}
              className="rounded-r-xl px-1.5 py-2 text-dark-500 transition-colors hover:text-red-400"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      ))}
      {onSaveCurrent && (
        <button
          type="button"
          onClick={onSaveCurrent}
          title="Enregistrer la vue actuelle"
          aria-label="Enregistrer la vue actuelle"
          className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl border border-dark-700/70 text-dark-300 transition-colors hover:border-gold-400/50 hover:text-gold-400"
        >
          <BookmarkPlus className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};

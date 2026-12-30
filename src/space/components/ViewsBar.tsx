import React from 'react';
import {
  Bookmark,
  BookmarkPlus,
  Box,
  Grid2x2,
  Building2,
  DoorOpen,
  Footprints,
  LayoutGrid,
  Plane,
  RotateCcw,
  X
} from 'lucide-react';
import { StudioView, ViewKind } from '../geometry/views';
import { SavedView } from '../types';
import { Lang, tr } from '../../i18n';

interface ViewsBarProps {
  active: StudioView;
  /** Vue enregistrée actuellement affichée (surlignage) */
  activeSavedId?: string | null;
  onChange: (kind: ViewKind) => void;
  /** Vues enregistrées par le concepteur */
  savedViews?: SavedView[];
  onApplySaved?: (view: SavedView) => void;
  onDeleteSaved?: (id: string) => void;
  /** Enregistre la pose actuelle de la caméra comme nouvelle vue */
  onSaveCurrent?: () => void;
  /** Vue client : libellés toujours visibles et cibles tactiles de 44 px. */
  labeled?: boolean;
  lang?: Lang;
  /** Mode multi-vues actif (bouton dans la même barre). */
  multiView?: boolean;
  onToggleMulti?: () => void;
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
  { kind: 'perspective', label: 'Perspective', icon: Box },
  { kind: 'drone', label: 'Drone', icon: Plane },
  { kind: 'immersion', label: 'Immersion', icon: Footprints }
];

export const ViewsBar: React.FC<ViewsBarProps> = ({
  active,
  activeSavedId = null,
  onChange,
  savedViews = [],
  onApplySaved,
  onDeleteSaved,
  onSaveCurrent,
  labeled = false,
  lang = 'fr',
  multiView = false,
  onToggleMulti
}) => {
  return (
    <div
      className={`custom-scrollbar mz-views${labeled ? ' mz-views-labeled' : ''} pointer-events-auto flex max-w-[calc(100vw-16px)] items-center gap-0.5 overflow-x-auto rounded-2xl border border-dark-800/80 bg-dark-900/90 p-1 shadow-xl shadow-black/40 backdrop-blur-xl sm:max-w-[calc(100vw-32px)]`}
      role="toolbar"
      aria-label="Vues de la pièce"
    >
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const label = tr(lang, item.label);
        const isActive = active === item.kind && !activeSavedId;
        return (
          <button
            key={item.kind}
            type="button"
            onClick={() => onChange(item.kind)}
            title={tr(lang, 'Vue {label}', { label })}
            aria-pressed={isActive}
            className={`flex ${
              labeled ? 'h-11 gap-1.5 rounded-xl px-3' : 'h-8 gap-1.5 rounded-xl px-2'
            } flex-shrink-0 items-center text-[11px] font-semibold transition-colors active:scale-95 xl:px-2.5 ${
              isActive
                ? 'bg-gold-400 text-dark-950 shadow-md shadow-gold-500/20'
                : 'text-dark-300 hover:bg-dark-800 hover:text-gold-400'
            }`}
          >
            <Icon className="h-3.5 w-3.5 flex-shrink-0" />
            <span className={labeled ? '' : 'hidden xl:inline'}>{label}</span>
          </button>
        );
      })}

      {/* Vues enregistrées */}
      {(savedViews.length > 0 || onSaveCurrent) && (
        <span className="mx-0.5 h-5 w-px flex-shrink-0 bg-dark-700/80" />
      )}
      {savedViews.map((view) => {
        const isActive = activeSavedId === view.id;
        return (
          <div
            key={view.id}
            className={`flex h-8 flex-shrink-0 items-center rounded-xl border transition-colors ${
              isActive
                ? 'border-gold-400/40 bg-gold-400/10 text-gold-300'
                : 'border-transparent text-dark-300 hover:border-dark-700/70 hover:bg-dark-800/70'
            }`}
          >
            <button
              type="button"
              onClick={() => onApplySaved?.(view)}
              title={`Vue enregistrée : ${view.name}`}
              aria-pressed={isActive}
              className="flex h-full items-center gap-1.5 rounded-l-xl pl-2 pr-1 text-[11px] font-semibold transition-colors hover:text-gold-400"
            >
              <Bookmark
                className="h-3 w-3 flex-shrink-0 text-gold-400"
                fill={isActive ? 'currentColor' : 'none'}
              />
              <span className="hidden max-w-[84px] truncate xl:inline">{view.name}</span>
            </button>
            {onDeleteSaved && (
              <button
                type="button"
                onClick={() => onDeleteSaved(view.id)}
                title={`Supprimer la vue « ${view.name} »`}
                aria-label={`Supprimer la vue ${view.name}`}
                className="flex h-full items-center rounded-r-xl pl-0.5 pr-1.5 text-dark-400 transition-colors hover:text-red-400"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        );
      })}
      {onSaveCurrent && (
        <button
          type="button"
          onClick={onSaveCurrent}
          title="Enregistrer la vue actuelle"
          aria-label="Enregistrer la vue actuelle"
          className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl text-dark-300 transition-colors hover:bg-dark-800 hover:text-gold-400"
        >
          <BookmarkPlus className="h-3.5 w-3.5" />
        </button>
      )}
      {onToggleMulti && (
        <>
          <span className="mx-0.5 h-5 w-px flex-shrink-0 bg-dark-700/80" />
          <button
            type="button"
            onClick={onToggleMulti}
            aria-pressed={multiView}
            aria-label="Multi-vues"
            title="Multi-vues : 2 à 6 fenêtres indépendantes pour zoomer chaque zone"
            className={`flex ${
              labeled ? 'h-11 gap-1.5 rounded-xl px-3' : 'h-8 gap-1.5 rounded-xl px-2'
            } flex-shrink-0 items-center text-[11px] font-semibold transition-colors active:scale-95 xl:px-2.5 ${
              multiView
                ? 'bg-gold-400 text-dark-950 shadow-md shadow-gold-500/20'
                : 'text-dark-300 hover:bg-dark-800 hover:text-gold-400'
            }`}
          >
            <Grid2x2 className="h-3.5 w-3.5 flex-shrink-0" />
            <span className={labeled ? '' : 'hidden xl:inline'}>Multi-vues</span>
          </button>
        </>
      )}
    </div>
  );
};

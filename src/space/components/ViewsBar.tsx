import React from 'react';
import { Box, Building2, DoorOpen, LayoutGrid, RotateCcw } from 'lucide-react';
import { StudioView, ViewKind } from '../geometry/views';

interface ViewsBarProps {
  active: StudioView;
  onChange: (kind: ViewKind) => void;
}

const ITEMS: Array<{ kind: ViewKind; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { kind: 'top', label: 'Haut', icon: LayoutGrid },
  { kind: 'face', label: 'Face', icon: Building2 },
  { kind: 'entrance', label: 'Entrée', icon: DoorOpen },
  { kind: 'back', label: 'Dos', icon: RotateCcw },
  { kind: 'perspective', label: 'Perspective', icon: Box }
];

export const ViewsBar: React.FC<ViewsBarProps> = ({ active, onChange }) => {
  return (
    <div
      className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-dark-700/70 bg-dark-900/85 p-1 shadow-2xl shadow-black/40 backdrop-blur-xl"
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
            className={`flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-semibold transition-all active:scale-95 ${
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
    </div>
  );
};

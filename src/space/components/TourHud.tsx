import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  X
} from 'lucide-react';
import { TourLiveState } from '../scene/TourController';

interface TourHudProps {
  state: TourLiveState;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onExit: () => void;
  onReplay: () => void;
}

/** HUD de lecture du parcours POV : libellé, progression, play/pause, suivant/précédent, quitter. */
export const TourHud: React.FC<TourHudProps> = ({
  state,
  onToggle,
  onPrev,
  onNext,
  onExit,
  onReplay
}) => {
  const done = state.phase === 'done';
  const idx = Math.min(state.waypointIndex, Math.max(0, state.total - 1));
  const overall = Math.max(0, Math.min(1, state.overall));
  const iconBtn =
    'flex h-9 w-9 items-center justify-center rounded-xl border border-dark-700/70 bg-dark-900/80 text-dark-200 transition-colors hover:border-gold-400/50 hover:text-gold-400 disabled:cursor-default disabled:opacity-30';

  return (
    <div className="pointer-events-auto absolute bottom-4 left-1/2 z-30 w-[min(620px,calc(100%-20px))] -translate-x-1/2 rounded-2xl border border-dark-700/70 bg-dark-900/95 p-3 shadow-2xl shadow-black/50 backdrop-blur-xl sm:bottom-5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-bold text-dark-50">
              {done ? 'Parcours terminé' : state.label}
            </span>
            <span className="flex-shrink-0 font-mono text-[10px] text-dark-400">
              {done ? `${state.total} / ${state.total}` : `${idx + 1} / ${state.total}`}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-dark-800">
            <div
              className="h-full rounded-full bg-gold-400 transition-[width] duration-150"
              style={{ width: `${Math.round(overall * 100)}%` }}
            />
          </div>
          <div className="mt-2 flex items-center gap-1">
            {Array.from({ length: Math.max(1, state.total) }).map((_, i) => (
              <span
                key={i}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  done || i <= idx ? 'bg-gold-400/80' : 'bg-dark-700'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onPrev}
            disabled={done || idx <= 0}
            title="Point précédent (←)"
            aria-label="Point précédent"
            className={iconBtn}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          {done ? (
            <button
              type="button"
              onClick={onReplay}
              title="Revoir le parcours"
              aria-label="Revoir le parcours"
              className="flex h-9 items-center gap-1.5 rounded-xl bg-gold-400 px-3 text-xs font-bold text-dark-950 transition-colors hover:bg-gold-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Revoir</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggle}
              title={state.playing ? 'Pause (Espace)' : 'Lecture (Espace)'}
              aria-label={state.playing ? 'Pause' : 'Lecture'}
              className="flex h-9 w-10 items-center justify-center rounded-xl bg-gold-400 text-dark-950 transition-colors hover:bg-gold-300"
            >
              {state.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={onNext}
            disabled={done || idx >= state.total - 1}
            title="Point suivant (→)"
            aria-label="Point suivant"
            className={iconBtn}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onExit}
            title="Explorer librement (Échap)"
            aria-label="Quitter le parcours et explorer librement"
            className="flex h-9 items-center gap-1.5 rounded-xl border border-dark-700/70 bg-dark-900/80 px-2.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-red-500/40 hover:text-red-300"
          >
            <X className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{done ? 'Explorer librement' : 'Quitter'}</span>
          </button>
        </div>
      </div>

      {done && (
        <p className="mt-2 text-center text-[10px] text-dark-400">
          « Explorer librement » rend la main à la caméra, ou « Revoir » relance le parcours.
        </p>
      )}
    </div>
  );
};

export default TourHud;

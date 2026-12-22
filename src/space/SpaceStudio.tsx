import React, { useCallback, useRef, useState } from 'react';
import { Box, Cloud, Download } from 'lucide-react';
import { useSpaceProject } from './state/projectStore';
import { SpaceCanvas, SpaceCanvasHandle } from './components/SpaceCanvas';
import { SetupWizard } from './components/SetupWizard';
import { ViewsBar } from './components/ViewsBar';
import { getViewLabel, StudioView, ViewKind } from './geometry/views';
import { resolveVenue } from './geometry/room';

const fmt = (value: number, decimals = 2) =>
  value.toLocaleString('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
    useGrouping: false
  });

/**
 * Mockz Espace — Phase 1 : moteur de pièce 3D + assistant « Espace ».
 */
export const SpaceStudio: React.FC = () => {
  const { project, updateProject, updateVenue, replaceVenue } = useSpaceProject();
  const canvasRef = useRef<SpaceCanvasHandle>(null);
  const [viewKind, setViewKind] = useState<StudioView>('perspective');
  const [toast, setToast] = useState<string | null>(null);

  const venue = project.venue;
  const rv = resolveVenue(venue);

  const homeHref = typeof window !== 'undefined' ? window.location.pathname : '/';

  const handleSetView = useCallback((kind: ViewKind) => {
    setViewKind(kind);
    canvasRef.current?.setView(kind, true);
  }, []);

  const handleExport = useCallback(() => {
    const dataUrl = canvasRef.current?.exportImage('png');
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.download = `mockz-espace-${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
    setToast('Rendu PNG exporté');
    window.setTimeout(() => setToast(null), 2800);
  }, []);

  const dimsLabel =
    venue.shape === 'circle'
      ? `Ø ${fmt(rv.radius * 2, 2)} m`
      : `${fmt(rv.width, 2)} × ${fmt(rv.depth, 2)} m`;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-dark-950 font-sans text-dark-50">
      {toast && (
        <div className="fixed right-4 top-20 z-50 flex items-center gap-2 rounded-xl border border-emerald-400 bg-emerald-500/95 px-4 py-2.5 text-xs font-semibold text-white shadow-xl lg:right-6">
          {toast}
        </div>
      )}

      {/* Header */}
      <header className="z-20 flex h-14 flex-shrink-0 select-none items-center justify-between border-b border-dark-700/60 bg-dark-900/90 px-3 backdrop-blur-xl sm:h-16 sm:px-5">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              window.location.href = homeHref;
            }}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-gold-500 to-gold-400 text-dark-950 shadow-lg shadow-gold-500/20 transition-transform hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:ring-offset-2 focus-visible:ring-offset-dark-900 sm:h-10 sm:w-10"
            title="Retour à l'accueil — changer de studio"
            aria-label="Retour à l'accueil Mockz"
          >
            <Box className="h-4 w-4 text-dark-950 sm:h-5 sm:w-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-black tracking-tight text-dark-50 sm:text-lg">
                Mockz Espace
              </span>
              <span className="hidden rounded-full border border-gold-400/25 bg-gold-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-gold-400 sm:inline sm:text-[10px]">
                Phase 1 · Pièce 3D
              </span>
            </div>
            <p className="hidden text-[11px] text-dark-400 md:block">
              {getViewLabel(viewKind)} · {fmt(rv.area, 1)} m² · {dimsLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <span
            className="hidden items-center gap-1 rounded-full border border-dark-700/60 bg-dark-800 px-2.5 py-1 text-[10px] text-dark-400 md:flex"
            title="Le brouillon est enregistré automatiquement sur cet appareil"
          >
            <Cloud className="h-3 w-3" />
            Brouillon enregistré
          </span>
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-1.5 rounded-xl bg-gold-400 px-3 py-2 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95 sm:px-4"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exporter PNG</span>
            <span className="sm:hidden">PNG</span>
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-hidden lg:flex-row">
        {/* Sidebar — assistant */}
        <aside className="custom-scrollbar max-h-[46vh] w-full flex-shrink-0 overflow-y-auto border-t border-dark-700/60 bg-dark-900/70 lg:h-full lg:max-h-none lg:w-[360px] lg:border-r lg:border-t-0">
          <SetupWizard
            venue={venue}
            ambience={project.ambience}
            onVenue={updateVenue}
            onReplaceVenue={replaceVenue}
            onAmbience={(ambience) => updateProject({ ambience })}
          />
          <div className="border-t border-dark-800/80 px-5 py-4">
            <p className="text-[10px] leading-relaxed text-dark-500">
              <span className="font-semibold text-dark-300">Phase 1 · Moteur de pièce.</span>{' '}
              Prochaine étape : les panneaux éditables, leurs visuels transparents et les stands.
            </p>
          </div>
        </aside>

        {/* Canvas 3D */}
        <main className="relative min-h-0 flex-1">
          <SpaceCanvas
            ref={canvasRef}
            venue={venue}
            ambience={project.ambience}
            onUserOrbit={() => setViewKind('free')}
          />

          {/* Dimensions badge */}
          <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-2 rounded-xl border border-dark-700/60 bg-dark-900/80 px-3 py-1.5 text-[10px] font-semibold text-dark-200 shadow-xl backdrop-blur-xl sm:left-4 sm:top-4 sm:text-[11px]">
            <span className="text-gold-400">{fmt(rv.area, 1)} m²</span>
            <span className="h-3 w-px bg-dark-700" />
            <span>{dimsLabel}</span>
            <span className="hidden h-3 w-px bg-dark-700 sm:block" />
            <span className="hidden text-dark-400 sm:block">H {fmt(rv.wallHeight, 2)} m</span>
          </div>

          {/* Vues */}
          <div className="absolute right-3 top-3 z-10 sm:right-4 sm:top-4">
            <ViewsBar active={viewKind} onChange={handleSetView} />
          </div>

          {/* Hint */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden items-center gap-2 rounded-xl border border-dark-700/50 bg-dark-900/70 px-3 py-1.5 text-[10px] text-dark-400 backdrop-blur-md sm:flex">
            Glissez pour orbiter · Molette ou pincez pour zoomer
          </div>
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-xl border border-dark-700/50 bg-dark-900/70 px-2.5 py-1.5 text-[10px] text-dark-400 backdrop-blur-md sm:hidden">
            Glissez pour explorer
          </div>
        </main>
      </div>
    </div>
  );
};

export default SpaceStudio;

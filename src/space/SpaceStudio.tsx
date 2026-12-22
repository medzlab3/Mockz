import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  Check,
  Circle,
  Home,
  Layers,
  Sparkles
} from 'lucide-react';

const ROADMAP = [
  { label: 'Phase 0 — Accueil, route dédiée & coquille du module', state: 'done' as const },
  { label: 'Phase 1 — Moteur de pièce : formes, porte, vues', state: 'next' as const },
  { label: 'Phase 2 — Panneaux éditables, visuels & transparence', state: 'todo' as const },
  { label: 'Phase 3 — Stands, surfaces vitrées & branding', state: 'todo' as const },
  { label: 'Phase 4 — Vues enregistrées & Parcours POV', state: 'todo' as const },
  { label: 'Phase 5 — Lien client, commentaires & BAT', state: 'todo' as const }
];

/**
 * Coquille du studio Mockz Espace (Phase 0).
 * Le moteur 3D, l'éditeur et la vue client arrivent aux phases suivantes.
 */
export const SpaceStudio: React.FC = () => {
  const homeHref = typeof window !== 'undefined' ? window.location.pathname : '/';

  return (
    <div className="relative flex h-full w-full flex-col overflow-y-auto overflow-x-hidden bg-dark-950 text-dark-50 font-sans">
      {/* Ambient backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-48 left-1/2 h-[480px] w-[760px] -translate-x-1/2 rounded-full bg-gold-400/[0.08] blur-[120px]" />
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,195,0,0.55) 1px, transparent 1px), linear-gradient(90deg, rgba(255,195,0,0.55) 1px, transparent 1px)',
            backgroundSize: '52px 52px',
            maskImage: 'radial-gradient(ellipse 75% 60% at 50% 38%, black, transparent 75%)',
            WebkitMaskImage: 'radial-gradient(ellipse 75% 60% at 50% 38%, black, transparent 75%)'
          }}
        />
      </div>

      {/* Header */}
      <header className="relative z-10 flex h-14 sm:h-16 flex-shrink-0 items-center justify-between border-b border-dark-700/60 bg-dark-900/80 px-4 sm:px-6 backdrop-blur-xl select-none">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-gold-500 to-gold-400 text-dark-950 shadow-lg shadow-gold-500/20">
            <Box className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base sm:text-lg font-black tracking-tight text-dark-50">
                Mockz Espace
              </span>
              <span className="rounded-full border border-gold-400/25 bg-gold-400/10 px-2 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-gold-400">
                Nouveau
              </span>
            </div>
            <p className="hidden sm:block text-[11px] text-dark-400">
              Configurateur 3D d'espaces, panneaux &amp; stands
            </p>
          </div>
        </div>

        <a
          href={homeHref}
          className="inline-flex items-center gap-1.5 rounded-xl border border-dark-700/60 bg-dark-800/80 px-3 py-2 text-xs font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
        >
          <Home className="h-3.5 w-3.5" />
          <span>Accueil</span>
        </a>
      </header>

      {/* Body */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 py-10 sm:px-8 sm:py-14">
        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-400">
              <Sparkles className="h-3.5 w-3.5" />
              Phase 0 — coquille prête
            </span>
            <h1 className="mt-3 text-3xl sm:text-5xl font-black leading-[1.06] tracking-tight text-dark-50">
              Votre espace 3D{' '}
              <span className="text-gold-400">se dessine ici.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-dark-300">
              Le module est branché. Prochaine étape&nbsp;: le moteur de pièce — rectangle, carré ou
              cercle, superficie, porte, murs et vues. Ensuite viendront les panneaux, les stands et
              le parcours POV.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href={homeHref}
                className="inline-flex items-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Retour au choix
              </a>
              <a
                href="?app=print"
                className="inline-flex items-center gap-2 rounded-xl border border-dark-700/70 bg-dark-800/80 px-4 py-2.5 text-xs font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Ouvrir Mockz Print
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Roadmap card */}
          <div className="rounded-3xl border border-dark-700/70 bg-dark-900/80 p-5 sm:p-6 shadow-2xl shadow-black/40">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-dark-400">
              <Layers className="h-3.5 w-3.5 text-gold-400" />
              Feuille de route
            </div>
            <ol className="mt-4 space-y-3">
              {ROADMAP.map((step) => (
                <li key={step.label} className="flex items-start gap-3">
                  {step.state === 'done' ? (
                    <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                      <Check className="h-3 w-3" />
                    </span>
                  ) : step.state === 'next' ? (
                    <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border border-gold-400/40 bg-gold-400/15 text-gold-400">
                      <Circle className="h-2.5 w-2.5 fill-current" />
                    </span>
                  ) : (
                    <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border border-dark-600/70 bg-dark-800 text-dark-500">
                      <Circle className="h-2.5 w-2.5" />
                    </span>
                  )}
                  <span
                    className={`text-xs leading-relaxed ${
                      step.state === 'done'
                        ? 'text-dark-200'
                        : step.state === 'next'
                          ? 'font-semibold text-gold-400'
                          : 'text-dark-400'
                    }`}
                  >
                    {step.label}
                  </span>
                </li>
              ))}
            </ol>
            <div className="mt-5 rounded-2xl border border-dark-700/60 bg-dark-950/60 p-4">
              <p className="text-[11px] leading-relaxed text-dark-400">
                <span className="font-semibold text-dark-200">Rappel parcours&nbsp;:</span> le
                concepteur prépare l'espace et ses panneaux, puis le client reçoit un lien et suit le
                parcours en POV avant de commenter ou valider.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 flex flex-col items-start justify-between gap-1 border-t border-dark-800/80 px-5 py-4 text-[11px] text-dark-500 sm:flex-row sm:items-center sm:px-8">
        <span>Mockz Espace — Phase 0.</span>
        <span>© 2026 · une création medz.design</span>
      </footer>
    </div>
  );
};

export default SpaceStudio;

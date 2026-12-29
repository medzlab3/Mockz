import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Box,
  Sparkles,
  FileUp,
  Sparkle,
  MessageSquare,
  LayoutGrid,
  Layers,
  Footprints,
  ShieldCheck
} from 'lucide-react';

/**
 * Écran d'arrivée : choix clair entre les deux studios Mockz.
 * Affiché uniquement sur la racine du site (sans paramètre de projet ou de partage).
 */
export const HomeChooser: React.FC = () => {
  return (
    <div className="relative h-full w-full overflow-y-auto overflow-x-hidden bg-dark-950 text-dark-50 font-sans">
      {/* Ambient backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-52 left-1/2 h-[560px] w-[880px] -translate-x-1/2 rounded-full bg-gold-400/10 blur-[130px]" />
        <div className="absolute bottom-[-260px] right-[-140px] h-[460px] w-[460px] rounded-full bg-gold-500/[0.06] blur-[110px]" />
        <div
          className="absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,195,0,0.55) 1px, transparent 1px), linear-gradient(90deg, rgba(255,195,0,0.55) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage: 'radial-gradient(ellipse 80% 65% at 50% 35%, black, transparent 75%)',
            WebkitMaskImage: 'radial-gradient(ellipse 80% 65% at 50% 35%, black, transparent 75%)'
          }}
        />
      </div>

      <div className="relative mx-auto flex min-h-full w-full max-w-6xl flex-col px-5 py-6 sm:px-8 sm:py-9">
        {/* Header */}
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-gold-500 to-gold-400 flex items-center justify-center shadow-lg shadow-gold-500/20 text-dark-950">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-lg tracking-tight text-dark-50">Mockz</span>
                <span className="text-[10px] sm:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-gold-400/10 text-gold-400 border border-gold-400/25">
                  Studio 3D
                </span>
              </div>
              <p className="text-[11px] text-dark-400 hidden sm:block">
                Choisissez l'atelier qui correspond à votre projet
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-dark-500">
            medz.design
          </span>
        </header>

        {/* Hero */}
        <main className="flex flex-1 flex-col justify-center py-9 sm:py-12">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-400">
              <Sparkles className="w-3.5 h-3.5" />
              Deux studios, un seul endroit
            </span>
            <h1 className="mt-3 text-3xl sm:text-5xl font-black tracking-tight leading-[1.06] text-dark-50">
              À quoi voulez-vous{' '}
              <span className="text-gold-400">donner vie</span>{' '}
              aujourd'hui&nbsp;?
            </h1>
            <p className="mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-dark-300">
              Un imprimé à présenter ou un espace à habiller&nbsp;? Chaque studio est un atelier 3D
              temps réel, avec lien client, commentaires et validation.
            </p>
          </div>

          {/* Studio cards */}
          <div className="mt-8 grid gap-4 sm:mt-10 sm:gap-5 md:grid-cols-2">
            {/* ── Mockz Print ─────────────────────────────────────── */}
            <a
              href="?app=print"
              className="group relative flex flex-col overflow-hidden rounded-3xl border border-dark-700/70 bg-dark-900/80 p-6 sm:p-7 shadow-2xl shadow-black/40 transition-all duration-300 hover:-translate-y-1 hover:border-gold-400/45 hover:bg-dark-850 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:ring-offset-2 focus-visible:ring-offset-dark-950"
            >
              <svg
                viewBox="0 0 200 160"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="pointer-events-none absolute -right-4 bottom-20 h-36 w-48 text-gold-400/[0.08] transition-transform duration-500 group-hover:scale-105 group-hover:text-gold-400/[0.13]"
              >
                <path d="M42 44 L100 30 L158 44 L158 118 L100 132 L42 118 Z" />
                <path d="M100 30 L100 132" />
                <path d="M54 56 L90 48 M54 70 L90 62 M54 84 L90 76 M54 98 L90 90" />
                <path d="M110 48 L146 56 M110 62 L146 70 M110 76 L146 84 M110 90 L146 98" />
              </svg>

              <div className="relative flex items-start justify-between gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-gold-400/25 bg-gold-400/10 text-gold-400">
                  <BookOpen className="h-6 w-6" />
                </div>
                <span className="rounded-full border border-dark-600/70 bg-dark-800 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-dark-300">
                  Imprimé
                </span>
              </div>

              <h2 className="relative mt-5 text-xl sm:text-2xl font-black tracking-tight text-dark-50">
                Mockz Print
              </h2>
              <p className="relative mt-1.5 text-xs font-semibold uppercase tracking-wider text-gold-400/90">
                Maquettes 3D pour l'imprimé
              </p>
              <p className="relative mt-3 text-sm leading-relaxed text-dark-300">
                Transformez un PDF ou vos visuels en livre, livret ou faire-part 3D. Feuilletage
                réaliste, papiers &amp; finitions, validation client.
              </p>

              <ul className="relative mt-5 space-y-2.5 text-xs text-dark-300">
                <li className="flex items-center gap-2.5">
                  <FileUp className="h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
                  <span>Import PDF multi-pages ou images par volet</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Sparkle className="h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
                  <span>Papiers, grammages, finitions &amp; BAT</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <MessageSquare className="h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
                  <span>Lien client, commentaires par page &amp; validation</span>
                </li>
              </ul>

              <div className="relative mt-7 flex flex-auto items-end">
                <div className="flex w-full items-center justify-between gap-3 border-t border-dark-700/60 pt-5">
                  <span className="hidden sm:inline text-[11px] font-semibold text-dark-400">
                    Livrets · brochures · faire-part
                  </span>
                  <span className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-dark-800 px-3.5 py-2.5 sm:py-2 text-xs font-bold text-dark-100 transition-colors group-hover:bg-gold-400 group-hover:text-dark-950">
                    Ouvrir le studio
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
                  </span>
                </div>
              </div>
            </a>

            {/* ── Mockz Espace ────────────────────────────────────── */}
            <a
              href="?app=space"
              className="group relative flex flex-col overflow-hidden rounded-3xl border border-gold-400/30 bg-gradient-to-b from-dark-850 to-dark-900/80 p-6 sm:p-7 shadow-2xl shadow-black/40 transition-all duration-300 hover:-translate-y-1 hover:border-gold-400/60 hover:from-dark-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:ring-offset-2 focus-visible:ring-offset-dark-950"
            >
              <svg
                viewBox="0 0 220 160"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="pointer-events-none absolute -right-3 bottom-20 h-36 w-52 text-gold-400/[0.09] transition-transform duration-500 group-hover:scale-105 group-hover:text-gold-400/[0.15]"
              >
                <rect x="34" y="36" width="152" height="94" rx="2" />
                <path d="M46 36v-7h26v7M80 36v-7h26v7M114 36v-7h26v7M148 36v-7h24v7" />
                <path d="M96 130v-8M96 130h26" />
                <path d="M58 104 C 82 72, 132 118, 166 78" strokeDasharray="4 7" />
                <circle cx="58" cy="104" r="4" />
                <circle cx="104" cy="92" r="4" />
                <circle cx="166" cy="78" r="4" />
              </svg>

              <div className="relative flex items-start justify-between gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-gold-400/40 bg-gold-400/15 text-gold-400 shadow-lg shadow-gold-500/10">
                  <Box className="h-6 w-6" />
                </div>
                <span className="rounded-full border border-gold-400/40 bg-gold-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-gold-400">
                  Nouveau
                </span>
              </div>

              <h2 className="relative mt-5 text-xl sm:text-2xl font-black tracking-tight text-dark-50">
                Mockz Espace
              </h2>
              <p className="relative mt-1.5 text-xs font-semibold uppercase tracking-wider text-gold-400/90">
                Espaces, panneaux &amp; stands 3D
              </p>
              <p className="relative mt-3 text-sm leading-relaxed text-dark-300">
                Dessinez un espace, habillez les panneaux, installez vos stands et faites visiter en
                POV avec un parcours guidé.
              </p>

              <ul className="relative mt-5 space-y-2.5 text-xs text-dark-300">
                <li className="flex items-center gap-2.5">
                  <LayoutGrid className="h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
                  <span>Espace rectangle, carré ou circulaire avec porte</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <ShieldCheck className="h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
                  <span>Panneaux éditables, visuels transparents, stands brandés</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Footprints className="h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
                  <span>Parcours POV, vues guidées &amp; lien client</span>
                </li>
              </ul>

              <div className="relative mt-7 flex flex-auto items-end">
                <div className="flex w-full items-center justify-between gap-3 border-t border-dark-700/60 pt-5">
                  <span className="hidden sm:inline text-[11px] font-semibold text-dark-400">
                    Showrooms · stands · événements
                  </span>
                  <span className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gold-400 px-3.5 py-2.5 sm:py-2 text-xs font-bold text-dark-950 transition-colors group-hover:bg-gold-300">
                    Ouvrir Mockz Espace
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
                  </span>
                </div>
              </div>
            </a>
          </div>
        </main>

        {/* Footer */}
        <footer className="flex flex-col items-start justify-between gap-1 border-t border-dark-800/80 pt-4 text-[11px] text-dark-500 sm:flex-row sm:items-center">
          <span>Mockz · studio 3D temps réel, sans installation.</span>
          <span className="text-dark-500">© 2026 · une création medz.design</span>
        </footer>
      </div>
    </div>
  );
};

export default HomeChooser;

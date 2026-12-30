import { lazy, Suspense, useEffect } from 'react';
import { recordOncePerSession } from './utils/productMetrics';
import { Loader2 } from 'lucide-react';
import { startDocumentI18n } from './i18nDom';

const PrintStudio = lazy(() => import('./print/PrintStudio'));
const SpaceStudio = lazy(() => import('./space/SpaceStudio'));
const UnifiedDashboard = lazy(() => import('./components/UnifiedDashboard'));
const ClientSpaceApp = lazy(() => import('./space/ClientSpaceApp'));

/**
 * Paramètres qui signalent une demande directe au studio Print
 * (liens de projet, liens client, liens de specs sans projet).
 * L'ordre de routage garantit qu'un lien partagé n'affiche jamais l'accueil.
 */
const PRINT_QUERY_KEYS = ['p', 'project', 'format', 'pages', 'weight', 'finish', 'angle', 'spread', 'view'];

function StudioLoading({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-dark-950 text-dark-100 font-sans">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-gold-400/30 bg-gold-400/10 text-gold-400 shadow-xl shadow-gold-500/10">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
      <p className="text-xs font-semibold text-dark-300">{label}</p>
    </div>
  );
}

export function App() {
  const params = new URLSearchParams(window.location.search);
  const app = params.get('app');
  useEffect(() => {
    recordOncePerSession(app === 'print' ? 'app_open_print' : 'app_open_space');
  }, [app]);
  useEffect(() => {
    let stop = startDocumentI18n();
    const onLang = () => {
      stop();
      stop = startDocumentI18n();
    };
    window.addEventListener('mockz:lang', onLang);
    return () => {
      window.removeEventListener('mockz:lang', onLang);
      stop();
    };
  }, []);

  // Mockz Espace : studio ou vue client
  if (app === 'space') {
    if (params.get('view') === 'client') {
      return (
        <Suspense fallback={<StudioLoading label="Préparation de votre espace…" />}>
          <ClientSpaceApp />
        </Suspense>
      );
    }
    if (!params.get('p')) {
      return (
        <Suspense fallback={<StudioLoading label="Chargement de vos projets…" />}>
          <UnifiedDashboard initialFilter="space" />
        </Suspense>
      );
    }
    return (
      <Suspense fallback={<StudioLoading label="Chargement de Mockz Espace…" />}>
        <SpaceStudio />
      </Suspense>
    );
  }

  // Mockz Print : tableau de bord « Mes projets » quand aucun projet ni spec n'est demandé
  const PRINT_SPEC_KEYS = ['format', 'pages', 'weight', 'finish', 'angle', 'spread'];
  const wantsPrintDashboard =
    app === 'print' &&
    !params.get('p') &&
    !params.get('project') &&
    params.get('view') !== 'client' &&
    !PRINT_SPEC_KEYS.some((key) => params.has(key));
  if (wantsPrintDashboard) {
    return (
      <Suspense fallback={<StudioLoading label="Chargement de vos projets…" />}>
        <UnifiedDashboard initialFilter="print" />
      </Suspense>
    );
  }

  // Mockz Print : demande explicite ou lien existant (projet, client, specs)
  if (app === 'print' || PRINT_QUERY_KEYS.some((key) => params.has(key))) {
    return (
      <Suspense fallback={<StudioLoading label="Chargement de Mockz Print…" />}>
        <PrintStudio />
      </Suspense>
    );
  }

  // Racine du site : un seul tableau de bord « Mes projets » (Espace + Print)
  return (
    <Suspense fallback={<StudioLoading label="Chargement de vos projets…" />}>
      <UnifiedDashboard initialFilter="all" />
    </Suspense>
  );
}

export default App;

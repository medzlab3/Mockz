import React from 'react';
import { AssetMeta, SavedView, SpaceProject, VenueSpec } from '../types';
import { SetupWizard } from './SetupWizard';
import { PanelsPanel } from './PanelsPanel';
import { AssetsPanel } from './AssetsPanel';
import { TourPanel } from './TourPanel';
import { ElementsPanel, SelectedElement } from './ElementsPanel';

export type SidebarTab = 'space' | 'panels' | 'elements' | 'assets' | 'tour';

interface SpaceSidebarProps {
  tab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  project: SpaceProject;
  updateVenue: (patch: Partial<VenueSpec>) => void;
  replaceVenue: (venue: VenueSpec) => void;
  updateProject: (patch: Partial<SpaceProject>) => void;
  mutateProject: (updater: (p: SpaceProject) => SpaceProject) => void;
  assetData: Record<string, string>;
  importFiles: (files: File[]) => Promise<AssetMeta[]>;
  removeAsset: (id: string) => void;
  selectedPanelId: string | null;
  onSelectPanel: (id: string | null) => void;
  selectedElement: SelectedElement | null;
  onSelectElement: (el: SelectedElement | null) => void;
  onStartTour: () => void;
  onStopTour: () => void;
  tourActive: boolean;
  onApplyView: (view: SavedView) => void;
}

const TABS: Array<{ id: SidebarTab; label: string }> = [
  { id: 'space', label: 'Espace' },
  { id: 'panels', label: 'Panneaux' },
  { id: 'elements', label: 'Éléments' },
  { id: 'assets', label: 'Visuels' },
  { id: 'tour', label: 'Visite' }
];

/**
 * Barre latérale du studio : onglets compacts (icône + libellé, sans badge
 * pour ne jamais déborder), les compteurs vivent dans les en-têtes de panneau.
 */
export const SpaceSidebar: React.FC<SpaceSidebarProps> = ({
  tab,
  onTabChange,
  project,
  updateVenue,
  replaceVenue,
  updateProject,
  mutateProject,
  assetData,
  importFiles,
  removeAsset,
  selectedPanelId,
  onSelectPanel,
  selectedElement,
  onSelectElement,
  onStartTour,
  onStopTour,
  tourActive,
  onApplyView
}) => {
  return (
    <div className="flex min-h-full flex-col">
      {/* Onglets */}
      <div
        role="tablist"
        aria-label="Sections de l'éditeur"
        className="sticky top-0 z-20 grid grid-cols-5 gap-1 border-b border-dark-800/80 bg-dark-900/95 px-2 py-1.5 backdrop-blur-xl"
      >
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`space-panel-${item.id}`}
              id={`space-tab-${item.id}`}
              onClick={() => onTabChange(item.id)}
              className={`relative flex min-w-0 items-center justify-center rounded-lg px-0.5 py-2 text-[11px] font-bold transition-colors ${
                active
                  ? 'bg-dark-800/90 text-gold-400'
                  : 'text-dark-300 hover:bg-dark-800/50 hover:text-dark-100'
              }`}
            >
              <span className="truncate">{item.label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1.5 left-1/2 h-[2px] w-5 -translate-x-1/2 rounded-full bg-gold-400"
                />
              )}
            </button>
          );
        })}
      </div>

      <div
        id={`space-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`space-tab-${tab}`}
        className="min-h-0 flex-1"
      >
        {tab === 'space' && (
          <SetupWizard
            venue={project.venue}
            annexes={project.annexes ?? []}
            ambience={project.ambience}
            assets={project.assets}
            assetData={assetData}
            importFiles={importFiles}
            onVenue={updateVenue}
            onAnnexes={(annexes) => updateProject({ annexes })}
            onReplaceVenue={replaceVenue}
            onAmbience={(ambience) => updateProject({ ambience })}
          />
        )}

        {tab === 'panels' && (
          <PanelsPanel
            project={project}
            mutateProject={mutateProject}
            assetData={assetData}
            importFiles={importFiles}
            selectedPanelId={selectedPanelId}
            onSelectPanel={onSelectPanel}
          />
        )}

        {tab === 'elements' && (
          <ElementsPanel
            project={project}
            mutateProject={mutateProject}
            assetData={assetData}
            importFiles={importFiles}
            selectedElement={selectedElement}
            onSelectElement={onSelectElement}
          />
        )}

        {tab === 'assets' && (
          <AssetsPanel
            project={project}
            mutateProject={mutateProject}
            assetData={assetData}
            importFiles={importFiles}
            removeAsset={removeAsset}
            selectedPanelId={selectedPanelId}
          />
        )}

        {tab === 'tour' && (
          <TourPanel
            project={project}
            mutateProject={mutateProject}
            onStartTour={onStartTour}
            onStopTour={onStopTour}
            tourActive={tourActive}
            onApplyView={onApplyView}
          />
        )}
      </div>
    </div>
  );
};

export default SpaceSidebar;

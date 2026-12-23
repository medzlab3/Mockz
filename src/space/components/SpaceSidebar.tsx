import React from 'react';
import { Box, Image as ImageIcon, Layers } from 'lucide-react';
import { AssetMeta, SpaceProject, VenueSpec } from '../types';
import { totalPanelCount } from '../geometry/panels';
import { SetupWizard } from './SetupWizard';
import { PanelsPanel } from './PanelsPanel';
import { AssetsPanel } from './AssetsPanel';

export type SidebarTab = 'space' | 'panels' | 'assets';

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
}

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
  onSelectPanel
}) => {
  const panelCount = totalPanelCount(project.runs);
  const assetCount = project.assets.length;

  const tabs: Array<{
    id: SidebarTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'space', label: 'Espace', icon: Box },
    { id: 'panels', label: 'Panneaux', icon: Layers, badge: panelCount },
    { id: 'assets', label: 'Visuels', icon: ImageIcon, badge: assetCount }
  ];

  return (
    <div className="flex min-h-full flex-col">
      {/* Onglets */}
      <div className="sticky top-0 z-20 grid grid-cols-3 gap-1 border-b border-dark-700/60 bg-dark-900/95 p-2 backdrop-blur-xl">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              aria-pressed={active}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-bold transition-all active:scale-95 ${
                active
                  ? 'bg-gold-400 text-dark-950 shadow-lg shadow-gold-500/15'
                  : 'text-dark-300 hover:bg-dark-800 hover:text-gold-400'
              }`}
            >
              <Icon className="h-3.5 w-3.5 flex-shrink-0" />
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`rounded-full px-1 font-mono text-[9px] ${
                    active ? 'bg-dark-950/15 text-dark-950' : 'bg-dark-800 text-dark-400'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {tab === 'space' && (
        <SetupWizard
          venue={project.venue}
          ambience={project.ambience}
          assets={project.assets}
          assetData={assetData}
          importFiles={importFiles}
          onVenue={updateVenue}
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

      <div className="mt-auto border-t border-dark-800/80 px-5 py-4">
        <p className="text-[10px] leading-relaxed text-dark-500">
          <span className="font-semibold text-dark-300">Édition libre · multi-entrées.</span>{' '}
          Cliquez un panneau en 3D, ou déposez une image directement dessus. Prochaine étape :
          les stands.
        </p>
      </div>
    </div>
  );
};

export default SpaceSidebar;

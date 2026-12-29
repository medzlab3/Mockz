import React from 'react';
import { ArrowRight, Eye, Film, Image as ImageIcon, Images, Link2 } from 'lucide-react';
import { SavedView, SpaceProject } from '../types';
import { SidebarHeader } from './SidebarHeader';
import { TourPanel } from './TourPanel';
import { Collapsible } from './Collapsible';
import { FlightSettings } from './FlightSettings';

interface PresentPanelProps {
  project: SpaceProject;
  mutateProject: (updater: (p: SpaceProject) => SpaceProject) => void;
  onStartTour: () => void;
  onStopTour: () => void;
  tourActive: boolean;
  onApplyView: (view: SavedView) => void;
  onShare: () => void;
  onPreview: () => void;
  onExportPng: () => void;
  onExportVideo: () => void;
  onOpenLibrary: () => void;
}

/**
 * Temps « Présenter » : on choisit un résultat (lien, image, vidéo) puis on
 * retrouve les vues et le parcours POV dans le même inspecteur.
 */
export const PresentPanel: React.FC<PresentPanelProps> = ({
  project,
  mutateProject,
  onStartTour,
  onStopTour,
  tourActive,
  onApplyView,
  onShare,
  onPreview,
  onExportPng,
  onExportVideo,
  onOpenLibrary
}) => {
  const waypoints = project.tour.waypoints.length;
  const views = project.views.length;
  const published = project.share?.version;

  return (
    <div className="flex flex-col">
      <SidebarHeader
        eyebrow="Présenter"
        title="Partager et exporter"
        description="Choisissez ce que vous voulez obtenir. Le lien, les retours et le BAT restent attachés à la version publiée."
      />

      <div className="mz-present">
        <button type="button" className="mz-outcome is-primary" onClick={onShare}>
          <span className="mz-outcome-icon" aria-hidden="true">
            <Link2 />
          </span>
          <span className="mz-outcome-txt">
            <strong>Envoyer un lien</strong>
            <span>
              {published
                ? `Version ${published} publiée · mettre à jour le lien`
                : `Publier la version 1 pour ${project.clientName || 'votre client'}`}
            </span>
          </span>
          <ArrowRight className="mz-outcome-arrow" aria-hidden="true" />
        </button>

        <button type="button" className="mz-outcome" onClick={onExportPng}>
          <span className="mz-outcome-icon" aria-hidden="true">
            <ImageIcon />
          </span>
          <span className="mz-outcome-txt">
            <strong>Exporter une image</strong>
            <span>Haute définition, prête à envoyer : paysage, carré, portrait ou story</span>
          </span>
          <ArrowRight className="mz-outcome-arrow" aria-hidden="true" />
        </button>

        <button type="button" className="mz-outcome" onClick={onExportVideo}>
          <span className="mz-outcome-icon" aria-hidden="true">
            <Film />
          </span>
          <span className="mz-outcome-txt">
            <strong>Exporter une vidéo</strong>
            <span>Film multi-vues pour montrer le projet au client</span>
          </span>
          <ArrowRight className="mz-outcome-arrow" aria-hidden="true" />
        </button>

        <div className="mz-present-links">
          <button type="button" className="mz-ghost-pill" onClick={onPreview}>
            <Eye aria-hidden="true" />
            Aperçu local
          </button>
          <button type="button" className="mz-ghost-pill" onClick={onOpenLibrary}>
            <Images aria-hidden="true" />
            Bibliothèque de visuels
          </button>
        </div>
      </div>

      <div className="mz-present-label">
        <span>Vues & parcours</span>
        <span>
          {waypoints} point{waypoints > 1 ? 's' : ''} · {views} vue{views > 1 ? 's' : ''}
        </span>
      </div>

      <div className="mz-tour-embed">
        <TourPanel
          bare
          project={project}
          mutateProject={mutateProject}
          onStartTour={onStartTour}
          onStopTour={onStopTour}
          tourActive={tourActive}
          onApplyView={onApplyView}
        />
      </div>

      <div className="px-4 pb-6">
        <Collapsible
          title="Réglages des vols"
          summary="Vue drone et vue Immersion : élévation, distance, hauteur, parcours"
        >
          <FlightSettings project={project} mutateProject={mutateProject} />
        </Collapsible>
      </div>
    </div>
  );
};

export default PresentPanel;

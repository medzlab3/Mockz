import React from 'react';
import {
  Camera,
  Download,
  FileCheck,
  Focus,
  FolderOpen,
  Menu,
  MessageSquare,
  Share2,
  Sparkles
} from 'lucide-react';
import { BookSettings, PageFormat, FORMAT_DIMENSIONS, BATApproval } from '../types';
import { ThemeToggle } from './ThemeToggle';
import { LanguageToggle } from './LanguageToggle';

interface HeaderProps {
  settings: BookSettings;
  projectName?: string;
  clientName?: string;
  commentsCount: number;
  batApproval: BATApproval | null;
  isSavingCloud?: boolean;
  onUpdateSettings: (newSettings: Partial<BookSettings>) => void;
  onOpenExportModal: () => void;
  onResetCamera: (preset: 'perspective' | 'front' | 'spine') => void;
  onCenterInView?: () => void;
  onOpenFinishesModal: () => void;
  onOpenCommentsModal: () => void;
  onOpenBATModal: () => void;
  onOpenShareModal: () => void;
  onToggleSidebar: () => void;
  onGoHome?: () => void;
  onGoProjects?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  projectName,
  clientName,
  commentsCount,
  batApproval,
  isSavingCloud = false,
  onUpdateSettings,
  onOpenExportModal,
  onResetCamera,
  onCenterInView,
  onOpenFinishesModal,
  onOpenCommentsModal,
  onOpenBATModal,
  onOpenShareModal,
  onToggleSidebar,
  onGoHome,
  onGoProjects
}) => {
  const coverWeight = settings.coverPaperWeight || settings.paperWeight || 350;

  return (
    <header className="print-head">
      <div className="ph-left">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="mz-icon-btn ph-menu"
          title="Ouvrir le panneau des pages"
          aria-label="Ouvrir le panneau des pages"
        >
          <Menu aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onGoHome}
          className="mz-logo"
          title="Retour à l’accueil, changer de studio"
          aria-label="Retour à l’accueil Mockz"
        >
          <span aria-hidden="true">M</span>
        </button>

        <div className="mz-brand">
          <span className="mz-wordmark">Mockz</span>
          <span className="mz-product ph-product">Print</span>
        </div>

        <div className="ph-proj">
          <span className="ph-proj-name" title={projectName || 'Nouveau projet'}>{projectName || 'Nouveau projet'}</span>
          <span className="ph-proj-meta">
            {clientName ? `${clientName} · ` : ''}
            Maquette 3D{isSavingCloud ? ' · synchronisation…' : ''}
          </span>
        </div>

        {batApproval?.approved && (
          <button
            type="button"
            className="ph-bat-tag"
            onClick={onOpenBATModal}
            title="Voir le certificat BAT signé"
          >
            <FileCheck aria-hidden="true" />
            BAT validé
          </button>
        )}
      </div>

      <div className="ph-center">
        <div className="ph-group" role="group" aria-label="Format du livret">
          {(Object.keys(FORMAT_DIMENSIONS) as PageFormat[]).map((fmt) => {
            const isSelected = settings.format === fmt;
            return (
              <button
                key={fmt}
                type="button"
                onClick={() => onUpdateSettings({ format: fmt })}
                className={`ph-seg${isSelected ? ' is-on' : ''}`}
                title={FORMAT_DIMENSIONS[fmt].label}
                aria-pressed={isSelected}
              >
                {fmt === 'a5' && 'A5'}
                {fmt === 'a4' && 'A4'}
                {fmt === 'square' && 'Carré'}
                {fmt === 'landscape' && 'Paysage'}
              </button>
            );
          })}
        </div>

        <div className="ph-group" role="group" aria-label="Vues caméra">
          <button
            type="button"
            onClick={() => onResetCamera('perspective')}
            className="ph-seg"
            title="Vue perspective"
          >
            <Camera aria-hidden="true" />
            <span>Perspective</span>
          </button>
          <button
            type="button"
            onClick={() => onResetCamera('front')}
            className="ph-seg"
            title="Vue face"
          >
            Face
          </button>
          <button
            type="button"
            onClick={() => onResetCamera('spine')}
            className="ph-seg"
            title="Vue tranche"
          >
            Tranche
          </button>
          {onCenterInView && (
            <button
              type="button"
              onClick={onCenterInView}
              className="ph-seg is-accent"
              title="Recentrer le livre dans l’écran"
            >
              <Focus aria-hidden="true" />
              <span>Recentrer</span>
            </button>
          )}
        </div>
      </div>

      <div className="ph-right">
        <LanguageToggle className="ph-icon" />
        <ThemeToggle className="ph-icon" />
        {onGoProjects && (
          <button
            type="button"
            onClick={onGoProjects}
            className="ph-btn ph-hide-sm"
            title="Mes projets, changer de client"
            aria-label="Mes projets"
          >
            <FolderOpen aria-hidden="true" />
            <span>Mes projets</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCommentsModal}
          className="ph-btn ph-hide-sm"
          title="Consulter et gérer les commentaires du client"
          aria-label={`Commentaires${commentsCount > 0 ? `, ${commentsCount} en attente` : ''}`}
        >
          <MessageSquare aria-hidden="true" />
          <span>Commentaires</span>
          {commentsCount > 0 && <b className="ph-count">{commentsCount}</b>}
        </button>

        <button
          type="button"
          onClick={onOpenFinishesModal}
          className="ph-btn ph-accent"
          title="Modifier le papier et la finition"
          aria-label="Papiers et finitions"
        >
          <Sparkles aria-hidden="true" />
          <span className="ph-hide-sm">Papiers &amp; finitions</span>
          <em className="ph-opt ph-hide-md">{coverWeight}g</em>
        </button>

        <button
          type="button"
          onClick={onOpenShareModal}
          className="ph-btn"
          title="Partager la maquette au client"
          aria-label="Partager"
        >
          <Share2 aria-hidden="true" />
          <span className="ph-hide-sm">Partager</span>
        </button>

        <button
          type="button"
          onClick={onOpenExportModal}
          className="ph-primary"
          title="Exporter : vues 3D en PNG, PDF du livret, plan de montage"
          aria-label="Exporter le livret"
        >
          <Download aria-hidden="true" />
          <span>
            Exporter
          </span>
        </button>
      </div>
    </header>
  );
};

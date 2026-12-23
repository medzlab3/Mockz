import React, { useState } from 'react';
import {
  CheckCircle2,
  FileCheck,
  Focus,
  Maximize,
  MessageSquare,
  Minimize,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { BookSettings, FORMAT_DIMENSIONS, BATApproval } from '../types';

interface ClientHeaderProps {
  settings: BookSettings;
  commentsCount: number;
  batApproval: BATApproval | null;
  onOpenFinishesModal: () => void;
  onOpenCommentsModal: () => void;
  onOpenBATModal: () => void;
  onRefresh: () => void;
  onCenterInView?: () => void;
  isRefreshing?: boolean;
}

export const ClientHeader: React.FC<ClientHeaderProps> = ({
  settings,
  commentsCount,
  batApproval,
  onOpenFinishesModal,
  onOpenCommentsModal,
  onOpenBATModal,
  onRefresh,
  onCenterInView,
  isRefreshing = false
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  };

  const coverWeight = settings.coverPaperWeight || settings.paperWeight || 350;
  const coverFinish = settings.coverPaperFinish || settings.paperFinish || 'matte';
  const insideWeight = settings.insidePaperWeight || settings.paperWeight || 120;
  const insideFinish = settings.insidePaperFinish || settings.paperFinish || 'matte';

  const finishShort = (finish: string) => {
    switch (finish) {
      case 'matte':
        return 'Couché Mat';
      case 'glossy':
        return 'Couché Brillant';
      case 'kraft':
        return 'Kraft';
      case 'textured':
        return 'Vergé';
      default:
        return finish;
    }
  };

  const approved = Boolean(batApproval?.approved);

  return (
    <>
      <header className="cs-head pc-head">
        <div className="cs-brand">
          <span className="cs-logo" aria-hidden="true">
            M
          </span>
          <div className="cs-title-block">
            <span className="cs-eyebrow">{approved ? 'BAT validé' : 'Aperçu client'}</span>
            <h1 className="cs-title">Mockz Print</h1>
            <p className="cs-sub">Maquette 3D · validation avant impression</p>
          </div>
        </div>

        <div className="pc-specs">
          <Sparkles aria-hidden="true" />
          <span className="pc-specs-strong">
            {(FORMAT_DIMENSIONS[settings.format] || FORMAT_DIMENSIONS.a5).label
              .split('(')[0]
              .trim()}
          </span>
          <span className="pc-specs-sep">·</span>
          <span>
            Couv. <b>{coverWeight}g</b> {finishShort(coverFinish)}
          </span>
          {settings.pageCount > 4 && (
            <>
              <span className="pc-specs-sep">·</span>
              <span>
                Int. <b>{insideWeight}g</b> {finishShort(insideFinish)}
              </span>
            </>
          )}
          <span className="pc-specs-sep">·</span>
          <span>{settings.pageCount} volets</span>
        </div>

        <div className="cs-head-actions">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="cs-icon"
            title="Actualiser pour charger les dernières modifications"
            aria-label="Actualiser la maquette"
          >
            <RefreshCw className={isRefreshing ? 'animate-spin' : undefined} aria-hidden="true" />
          </button>

          {onCenterInView && (
            <button
              type="button"
              onClick={onCenterInView}
              className="cs-icon cs-hide-sm"
              title="Recentrer le livre dans l’écran"
              aria-label="Recentrer la vue"
            >
              <Focus aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenFinishesModal}
            className="cs-pill cs-hide-sm"
            title="Tester les finitions et choisir le papier"
          >
            <Sparkles aria-hidden="true" />
            Papiers &amp; finitions
          </button>

          <button
            type="button"
            onClick={onOpenCommentsModal}
            className="cs-pill cs-hide-sm"
            title="Laisser un commentaire ou une remarque"
            aria-label={`Commentaires${commentsCount > 0 ? `, ${commentsCount}` : ''}`}
          >
            <MessageSquare aria-hidden="true" />
            Commenter
            {commentsCount > 0 && <b className="cs-count">{commentsCount}</b>}
          </button>

          <button
            type="button"
            onClick={onOpenBATModal}
            className={approved ? 'cs-pill is-ok cs-hide-sm' : 'cs-primary cs-hide-sm'}
            title="Valider le bon à tirer"
          >
            {approved ? <FileCheck aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
            {approved ? 'BAT validé' : 'Valider le BAT'}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="cs-icon"
            title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
            aria-label={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
          >
            {isFullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
          </button>
        </div>
      </header>

      {/* Actions mobile avec libellés visibles */}
      <div className="pc-mobile-bar" role="group" aria-label="Actions de validation">
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="pc-mobile-btn"
        >
          <RefreshCw className={isRefreshing ? 'animate-spin' : undefined} aria-hidden="true" />
          Actualiser
        </button>
        {onCenterInView && (
          <button type="button" onClick={onCenterInView} className="pc-mobile-btn">
            <Focus aria-hidden="true" />
            Recentrer
          </button>
        )}
        <button type="button" onClick={onOpenFinishesModal} className="pc-mobile-btn">
          <Sparkles aria-hidden="true" />
          Finitions
        </button>
        <button type="button" onClick={onOpenCommentsModal} className="pc-mobile-btn">
          <MessageSquare aria-hidden="true" />
          Commenter
          {commentsCount > 0 && <b className="cs-count">{commentsCount}</b>}
        </button>
        <button
          type="button"
          onClick={onOpenBATModal}
          className={`pc-mobile-btn ${approved ? 'is-ok' : 'is-main'}`}
        >
          {approved ? <FileCheck aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
          {approved ? 'BAT validé' : 'Valider le BAT'}
        </button>
      </div>
    </>
  );
};

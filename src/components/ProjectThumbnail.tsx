import React, { useEffect, useRef, useState } from 'react';
import { SpaceProject } from '../space/types';
import { readThumbnail } from '../thumbnails/cache';
import { ensureThumbnail, peekThumbnail, ThumbKind, thumbKey } from '../thumbnails/service';

interface ProjectThumbnailProps {
  kind: ThumbKind;
  id: string;
  /** Version du projet (updatedAt) : invalide la miniature quand elle change. */
  stamp: string;
  /** Brouillon Espace (source du rendu). Inutile pour Print, relu du stockage. */
  project?: SpaceProject | null;
  /** Aperçu immédiat tant que la miniature réelle n'est pas prête. */
  fallback: React.ReactNode;
}

/**
 * Miniature réelle d'une carte du tableau de bord : la scène 3D du projet
 * ou le livret fermé, rendue hors écran puis gardée en cache. L'aperçu
 * simplifié (plan, couverture) reste affiché en attendant, et si le rendu
 * 3D est impossible sur cet appareil.
 */
export const ProjectThumbnail: React.FC<ProjectThumbnailProps> = ({
  kind,
  id,
  stamp,
  project,
  fallback
}) => {
  const key = thumbKey(kind, id);
  const [url, setUrl] = useState<string | null>(() => peekThumbnail(key, stamp));
  const hostRef = useRef<HTMLSpanElement | null>(null);
  const projectRef = useRef<SpaceProject | null | undefined>(project);
  projectRef.current = project;

  useEffect(() => {
    let cancelled = false;
    let requested = false;
    let observer: IntersectionObserver | null = null;
    let fallbackTimer = 0;

    const stopWaiting = () => {
      observer?.disconnect();
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
    };
    const request = () => {
      if (requested) return;
      requested = true;
      ensureThumbnail(kind, id, stamp, projectRef.current).then((result) => {
        if (!cancelled && result) setUrl(result);
      });
    };

    const known = peekThumbnail(key, stamp);
    if (known) {
      setUrl(known);
      return;
    }
    setUrl(null);
    if (kind === 'space' && !projectRef.current) return;

    // Cache persistant : miniature affichée dès la lecture, sans repasser
    // par l'aperçu simplifié au rechargement de la page.
    readThumbnail(key).then((record) => {
      if (cancelled || !record || record.stamp !== stamp) return;
      requested = true;
      setUrl(record.url);
      stopWaiting();
    });

    const host = hostRef.current;
    if (host && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            stopWaiting();
            request();
          }
        },
        { rootMargin: '180px' }
      );
      observer.observe(host);
    } else {
      request();
    }
    // Filet : onglet en arrière-plan ou navigateur sans IntersectionObserver,
    // la miniature se prépare quand même.
    fallbackTimer = window.setTimeout(() => {
      stopWaiting();
      request();
    }, 1200);
    return () => {
      cancelled = true;
      stopWaiting();
    };
  }, [key, kind, id, stamp]);

  return (
    <span ref={hostRef} className={`ud-thumb${url ? ' is-ready' : ''}`}>
      <span className="ud-thumb-fallback" aria-hidden={url ? true : undefined}>
        {fallback}
      </span>
      {url && <img className="ud-thumb-img" src={url} alt="" draggable={false} />}
    </span>
  );
};

export default ProjectThumbnail;

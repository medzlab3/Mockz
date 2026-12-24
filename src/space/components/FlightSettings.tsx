import React from 'react';
import { Footprints, Plane, RotateCcw } from 'lucide-react';
import { SpaceProject } from '../types';
import { NumberField } from './NumberField';
import {
  DRONE_ALTITUDE_OFFSET_DEFAULT,
  DRONE_DISTANCE_MAX,
  DRONE_DISTANCE_MIN,
  DRONE_DURATION_MAX,
  DRONE_DURATION_MIN,
  DRONE_TOTAL_SECONDS
} from '../geometry/drone';
import {
  IMMERSION_CLEARANCE_DEFAULT,
  IMMERSION_CLEARANCE_MAX,
  IMMERSION_CLEARANCE_MIN,
  IMMERSION_DURATION_MAX,
  IMMERSION_DURATION_MIN,
  IMMERSION_HEIGHT_DEFAULT,
  IMMERSION_HEIGHT_MAX,
  IMMERSION_HEIGHT_MIN,
  IMMERSION_LOOKAHEAD_DEFAULT,
  IMMERSION_LOOKAHEAD_MAX,
  IMMERSION_LOOKAHEAD_MIN,
  IMMERSION_TOTAL_SECONDS
} from '../geometry/immersion';

interface FlightSettingsProps {
  project: SpaceProject;
  mutateProject: (updater: (p: SpaceProject) => SpaceProject) => void;
  /** Masque les titres de section quand le panneau parent les affiche déjà. */
  compact?: boolean;
  /** Limite le panneau à un seul vol (panneau flottant du studio). */
  focus?: 'drone' | 'immersion' | 'all';
}

const ResetButton: React.FC<{ onClick: () => void; label: string }> = ({ onClick, label }) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    aria-label={label}
    className="inline-flex items-center gap-1 rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/50 hover:text-gold-400"
  >
    <RotateCcw className="h-3 w-3" aria-hidden="true" />
    Réinitialiser
  </button>
);

/**
 * Réglages des vols de présentation : vue Drone et vue Immersion.
 * Les valeurs sont stockées dans le projet et appliquées en direct si le vol
 * est en cours de lecture.
 */
export const FlightSettings: React.FC<FlightSettingsProps> = ({
  project,
  mutateProject,
  compact = false,
  focus = 'all'
}) => {
  const showDrone = focus === 'all' || focus === 'drone';
  const showImmersion = focus === 'all' || focus === 'immersion';
  const drone = project.droneSettings ?? {};
  const immersion = project.immersionSettings ?? {};

  const setDrone = (patch: SpaceProject['droneSettings']) =>
    mutateProject((p) => ({
      ...p,
      droneSettings: { ...(p.droneSettings ?? {}), ...patch }
    }));

  const setImmersion = (patch: SpaceProject['immersionSettings']) =>
    mutateProject((p) => ({
      ...p,
      immersionSettings: { ...(p.immersionSettings ?? {}), ...patch }
    }));

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {showDrone && (
      <section className="space-y-2.5">
        {!compact && (
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-gold-400">
              <Plane className="h-3.5 w-3.5" aria-hidden="true" />
              Vue drone
            </span>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <NumberField
            label="Élévation"
            value={drone.altitudeOffset ?? DRONE_ALTITUDE_OFFSET_DEFAULT}
            onChange={(v) => setDrone({ altitudeOffset: v })}
            min={-2}
            max={12}
            unit="m"
            decimals={2}
          />
          <NumberField
            label="Distance"
            value={drone.distanceFactor ?? 1}
            onChange={(v) => setDrone({ distanceFactor: v })}
            min={DRONE_DISTANCE_MIN}
            max={DRONE_DISTANCE_MAX}
            unit="×"
            decimals={2}
          />
          <div className="col-span-2">
            <NumberField
              label="Durée du vol"
              value={drone.duration ?? DRONE_TOTAL_SECONDS}
              onChange={(v) => setDrone({ duration: v })}
              min={DRONE_DURATION_MIN}
              max={DRONE_DURATION_MAX}
              unit="s"
              decimals={1}
            />
          </div>
        </div>
        <p className="text-[10px] leading-relaxed text-dark-400">
          Élévation : décalage ajouté à la hauteur automatique au-dessus des murs (positif = plus
          haut, pour voir l’intérieur). Distance : 1 = automatique, 0,7 = plus près, 1,3 = plus
          loin.
        </p>
        <ResetButton
          label="Réinitialiser les réglages de la vue drone"
          onClick={() => mutateProject((p) => ({ ...p, droneSettings: undefined }))}
        />
      </section>
      )}

      {showImmersion && (
      <section
        className={`space-y-2.5 ${
          showDrone ? 'border-t border-dark-800/80 pt-4' : ''
        }`}
      >
        {!compact && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-gold-400">
            <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
            Vue immersion
          </span>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <NumberField
            label="Hauteur du vol"
            value={immersion.height ?? IMMERSION_HEIGHT_DEFAULT}
            onChange={(v) => setImmersion({ height: v })}
            min={IMMERSION_HEIGHT_MIN}
            max={IMMERSION_HEIGHT_MAX}
            unit="m"
            decimals={2}
          />
          <NumberField
            label="Marge éléments"
            value={immersion.clearance ?? IMMERSION_CLEARANCE_DEFAULT}
            onChange={(v) => setImmersion({ clearance: v })}
            min={IMMERSION_CLEARANCE_MIN}
            max={IMMERSION_CLEARANCE_MAX}
            unit="m"
            decimals={2}
          />
          <NumberField
            label="Regard devant"
            value={immersion.lookAhead ?? IMMERSION_LOOKAHEAD_DEFAULT}
            onChange={(v) => setImmersion({ lookAhead: v })}
            min={IMMERSION_LOOKAHEAD_MIN}
            max={IMMERSION_LOOKAHEAD_MAX}
            unit="m"
            decimals={2}
          />
          <NumberField
            label="Durée du parcours"
            value={immersion.duration ?? IMMERSION_TOTAL_SECONDS}
            onChange={(v) => setImmersion({ duration: v })}
            min={IMMERSION_DURATION_MIN}
            max={IMMERSION_DURATION_MAX}
            unit="s"
            decimals={1}
          />
        </div>
        <div>
          <span className="text-[10px] font-semibold text-dark-400">Sens du parcours</span>
          <div className="mt-1 flex gap-1 rounded-xl border border-dark-800 bg-dark-950/50 p-1">
            {[
              { id: 'normal', label: 'Normal' },
              { id: 'reverse', label: 'Inversé' }
            ].map((o) => {
              const active = (immersion.reverse ? 'reverse' : 'normal') === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setImmersion({ reverse: o.id === 'reverse' })}
                  className={`flex-1 rounded-lg px-1.5 py-1.5 text-[10px] font-bold transition-colors ${
                    active
                      ? 'bg-gold-400 text-dark-950'
                      : 'text-dark-300 hover:bg-dark-800/80 hover:text-dark-100'
                  }`}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>
        <p className="text-[10px] leading-relaxed text-dark-400">
          Hauteur au-dessus du sol, marge de contournement autour des éléments hauts, avancée du
          regard devant la caméra et durée de la boucle. Inversé change le sens de parcours.
        </p>
        <ResetButton
          label="Réinitialiser les réglages de la vue immersion"
          onClick={() => mutateProject((p) => ({ ...p, immersionSettings: undefined }))}
        />
      </section>
      )}
    </div>
  );
};

export default FlightSettings;

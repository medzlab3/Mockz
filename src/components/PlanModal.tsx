import React, { useEffect, useRef, useState } from 'react';
import { Check, Crown, KeyRound, Lock, X } from 'lucide-react';
import { useModalFocus } from '../utils/useModalFocus';
import {
  activateUnlockCode,
  FREE_LIMITS,
  projectQuotaLabel,
  readEntitlements,
  type Entitlements
} from '../utils/plan';
import { CONTENT_PACKS, packCountLabel } from '../space/contentPacks';

interface PlanModalProps {
  open: boolean;
  onClose: () => void;
  /** Nombre de projets actuels (Espace + Print) pour afficher le quota. */
  projectCount?: number;
  onChanged?: (ent: Entitlements) => void;
}

/** Offre, limites gratuites et déblocage par code (Pro ou packs à l'acte). */
export const PlanModal: React.FC<PlanModalProps> = ({ open, onClose, projectCount, onChanged }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, open, { onEscape: onClose });
  const [ent, setEnt] = useState<Entitlements>(() => readEntitlements());
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (open) {
      setEnt(readEntitlements());
      setMessage(null);
    }
  }, [open]);

  if (!open) return null;

  const activate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    const res = activateUnlockCode(code);
    setEnt(res.entitlements);
    setMessage({ ok: res.ok, text: res.message });
    if (res.ok) {
      setCode('');
      onChanged?.(res.entitlements);
    }
  };

  const packUnlocked = (id: string) => ent.pro || ent.packs.includes(id);

  return (
    <div
      className="mz-share-modal fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Offre et packs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-dark-700/70 bg-dark-900 p-5 text-dark-100 shadow-2xl shadow-black/60"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
              <Crown className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
                Offre et packs
              </p>
              <h2 className="text-base font-black tracking-tight text-dark-50">
                {ent.pro ? 'Mockz Pro activé' : 'Offre gratuite'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-dark-800 text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="mt-3 space-y-1.5 text-[11px]">
          <li className="flex items-start gap-2 rounded-lg border border-dark-800 bg-dark-950/50 px-2.5 py-2 text-dark-300">
            <Check className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
            <span>
              Projets : {(projectCount ?? 0) > 0 ? projectQuotaLabel(projectCount ?? 0, ent) : ent.pro ? 'illimités (Pro)' : `limités à ${FREE_LIMITS.maxProjects} (gratuit)`}.
            </span>
          </li>
          <li className="flex items-start gap-2 rounded-lg border border-dark-800 bg-dark-950/50 px-2.5 py-2 text-dark-300">
            {ent.pro ? (
              <Check className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
            ) : (
              <Lock className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-dark-400" />
            )}
            <span>
              Exports image : {ent.pro ? 'jusqu’en 4K, sans filigrane' : `Full HD (${FREE_LIMITS.maxImageLongSide} px) avec filigrane discret « Mockz »`} ; vidéo : {ent.pro ? 'jusqu’en 2K' : 'Full HD 1080p'}.
            </span>
          </li>
          <li className="flex items-start gap-2 rounded-lg border border-dark-800 bg-dark-950/50 px-2.5 py-2 text-dark-300">
            <Check className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
            <span>
              Catalogue de base (mobilier, accueil, panneaux) et variantes : toujours inclus.
            </span>
          </li>
        </ul>

        <div className="mt-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">
            Packs de contenus (achat à l’acte)
          </p>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {CONTENT_PACKS.map((pack) => {
              const ok = packUnlocked(pack.id);
              return (
                <li
                  key={pack.id}
                  className="rounded-xl border border-dark-800 bg-dark-950/50 px-2.5 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-dark-100">{pack.name}</span>
                    {ok ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-gold-400/40 bg-gold-400/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-gold-400">
                        <Check className="h-3 w-3" /> Débloqué
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-dark-700 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-dark-400">
                        <Lock className="h-3 w-3" /> {packCountLabel(pack)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[10px] leading-snug text-dark-400">{pack.description}</p>
                </li>
              );
            })}
          </ul>
        </div>

        <form onSubmit={activate} className="mt-4 rounded-xl border border-dark-800 bg-dark-950/60 p-3">
          <label className="block">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold text-dark-400">
              <KeyRound className="h-3 w-3" /> Code d’activation (Pro ou pack)
            </span>
            <div className="mt-1 flex gap-2">
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="MZ-PRO-XXXX ou MZ-FOOD-XXXX"
                aria-label="Code d’activation"
                className="min-w-0 flex-1 rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-2 font-mono text-[11px] uppercase text-dark-50 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
              />
              <button
                type="submit"
                disabled={!code.trim()}
                className="h-9 rounded-xl bg-gold-400 px-3 text-[11px] font-bold text-dark-950 transition-colors hover:bg-gold-300 disabled:opacity-40"
              >
                Activer
              </button>
            </div>
          </label>
          {message && (
            <p
              role="status"
              className={`mt-2 text-[10px] font-semibold ${message.ok ? 'text-gold-300' : 'text-red-300'}`}
            >
              {message.text}
            </p>
          )}
          <p className="mt-2 text-[10px] leading-relaxed text-dark-500">
            Le code est vérifié sur cet appareil, sans serveur ni abonnement. Pro débloque tous les
            packs et retire les limites ; un code de pack débloque sa famille d’éléments.
          </p>
        </form>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl border border-dark-700/70 px-3 text-[11px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};

export default PlanModal;

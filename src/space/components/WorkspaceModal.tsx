import React, { useEffect, useState, useRef } from 'react';
import {
  Check,
  Cloud,
  Copy,
  HardDrive,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  X
} from 'lucide-react';
import { useModalFocus } from '../../utils/useModalFocus';
import {
  createCloudWorkspace,
  formatWorkspaceKey,
  joinCloudWorkspace,
  leaveCloudWorkspace,
  loadWorkspaceProfile,
  validateWorkspaceKeyInput,
  WorkspaceProfile
} from '../cloud/workspace';

interface WorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  /** Appelé quand le profil vient d'être créé/rejoint (déclenche la synchro globale). */
  onConnected: (profile: WorkspaceProfile) => Promise<void> | void;
  /** Appelé quand l'espace est modifié / déconnecté. */
  onProfileChange: (profile: WorkspaceProfile | null) => void;
}

type Mode = 'create' | 'join';

export const WorkspaceModal: React.FC<WorkspaceModalProps> = ({
  open,
  onClose,
  onConnected,
  onProfileChange
}) => {
  const [profile, setProfile] = useState<WorkspaceProfile | null>(() => loadWorkspaceProfile());
  const [mode, setMode] = useState<Mode>('create');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, open);

  const [copied, setCopied] = useState(false);
  const [justCreated, setJustCreated] = useState(false);

  useEffect(() => {
    if (!open) return;
    setProfile(loadWorkspaceProfile());
    setError('');
    setBusy(false);
    setCopied(false);
    setJustCreated(false);
    setKeyInput('');
    setMode('create');
    setName('');
    setEmail('');
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const updateProfile = (next: WorkspaceProfile | null) => {
    setProfile(next);
    onProfileChange(next);
  };

  const handleCreate = async () => {
    setBusy(true);
    setError('');
    try {
      const created = await createCloudWorkspace(name.trim() || 'Mon espace', email);
      updateProfile(created);
      setJustCreated(true);
      await onConnected(created);
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      setError(
        /failed to fetch|networkerror|load failed/i.test(raw)
          ? 'Connexion impossible. Vérifiez votre réseau puis réessayez.'
          : raw || 'Création impossible pour le moment.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    if (!validateWorkspaceKeyInput(keyInput)) {
      setError('Clé invalide : 20 lettres/chiffres (les tirets sont facultatifs).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { profile: joined } = await joinCloudWorkspace(keyInput);
      updateProfile(joined);
      setJustCreated(false);
      await onConnected(joined);
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      setError(
        /failed to fetch|networkerror|load failed/i.test(raw)
          ? 'Connexion impossible. Vérifiez votre réseau puis réessayez.'
          : raw || 'Connexion impossible pour le moment.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!profile) return;
    const text = formatWorkspaceKey(profile.key);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopied(true);
      } catch {
        /* ignore */
      }
      ta.remove();
    }
  };

  const handleSync = async () => {
    if (!profile) return;
    setBusy(true);
    setError('');
    try {
      await onConnected(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Synchronisation impossible.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = () => {
    leaveCloudWorkspace();
    updateProfile(null);
    setJustCreated(false);
    setMode('create');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Espace de travail cloud"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="my-auto w-full max-w-xl overflow-hidden rounded-3xl border border-dark-700/80 bg-dark-900 shadow-2xl shadow-black/60">
        <div className="flex items-start justify-between gap-4 border-b border-dark-800/80 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight text-dark-50">
                Espace de travail cloud
              </h2>
              <p className="mt-0.5 text-[11px] leading-relaxed text-dark-400">
                Gratuit, sans mot de passe : une clé secrète relie vos projets entre vos appareils.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Fermer"
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl border border-dark-800 bg-dark-950/50 text-dark-400 transition-colors hover:border-dark-600 hover:text-dark-100 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto px-5 py-4 sm:px-6">
          {!profile ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-2xl border border-dark-700/60 bg-dark-950/50 px-3.5 py-3">
                <HardDrive className="mt-0.5 h-4 w-4 flex-shrink-0 text-gold-400" />
                <p className="text-[11px] leading-relaxed text-dark-300">
                  <span className="font-semibold text-dark-100">Sans compte,</span> tous vos projets
                  sont déjà enregistrés automatiquement sur cet appareil et restent accessibles dans
                  « Mes projets ». Créez un espace cloud uniquement pour les sauvegarder en ligne
                  ou les retrouver sur un autre appareil.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-2xl border border-dark-800 bg-dark-950/60 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('create');
                    setError('');
                  }}
                  className={`rounded-xl px-3 py-2 text-[11px] font-bold transition-colors ${
                    mode === 'create'
                      ? 'bg-gold-400/15 text-gold-400'
                      : 'text-dark-400 hover:text-dark-100'
                  }`}
                >
                  Créer mon espace
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('join');
                    setError('');
                  }}
                  className={`rounded-xl px-3 py-2 text-[11px] font-bold transition-colors ${
                    mode === 'join'
                      ? 'bg-gold-400/15 text-gold-400'
                      : 'text-dark-400 hover:text-dark-100'
                  }`}
                >
                  J’ai déjà une clé
                </button>
              </div>

              {mode === 'create' ? (
                <div className="space-y-3">
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">
                      Nom de l’espace
                    </span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex. Studio Medz"
                      maxLength={60}
                      autoFocus
                      className="mt-1.5 w-full rounded-xl border border-dark-700/70 bg-dark-950/60 px-3 py-2.5 text-sm text-dark-50 outline-none transition-colors placeholder:text-dark-500 focus:border-gold-400/50"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">
                      Email (optionnel, pour vous repérer)
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="vous@exemple.com"
                      maxLength={120}
                      className="mt-1.5 w-full rounded-xl border border-dark-700/70 bg-dark-950/60 px-3 py-2.5 text-sm text-dark-50 outline-none transition-colors placeholder:text-dark-500 focus:border-gold-400/50"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleCreate}
                    disabled={busy}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-xs font-black text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-[0.99] disabled:opacity-60"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                    {busy ? 'Création et envoi des projets…' : 'Créer et sauvegarder en ligne'}
                  </button>
                  <p className="text-[10px] leading-relaxed text-dark-400">
                    Une clé d’espace sera générée. Conservez-la : elle sert d’identifiant de compte
                    pour retrouver vos projets sur un autre navigateur ou téléphone.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">
                      Clé d’espace
                    </span>
                    <div className="relative mt-1.5">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dark-500" />
                      <input
                        type="text"
                        value={keyInput}
                        onChange={(e) => setKeyInput(e.target.value)}
                        placeholder="ABCD-EFGH-IJKL-MNOP-QRST"
                        autoFocus
                        autoCapitalize="characters"
                        spellCheck={false}
                        aria-label="Clé d’espace"
                        className="w-full rounded-xl border border-dark-700/70 bg-dark-950/60 py-2.5 pl-9 pr-3 font-mono text-sm tracking-wider text-dark-50 outline-none transition-colors placeholder:text-dark-500 focus:border-gold-400/50"
                      />
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={handleJoin}
                    disabled={busy}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-xs font-black text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-[0.99] disabled:opacity-60"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    {busy ? 'Récupération de vos projets…' : 'Retrouver mes projets'}
                  </button>
                  <p className="text-[10px] leading-relaxed text-dark-400">
                    Vos projets cloud sont copiés sur cet appareil. Les projets locaux plus récents
                    sont envoyés dans le même mouvement.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {justCreated && (
                <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.06] px-3.5 py-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} /> Espace créé et projets envoyés
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-dark-300">
                    Notez la clé ci-dessous dans votre gestionnaire de mots de passe : sans elle,
                    impossible de retrouver cet espace sur un autre appareil.
                  </p>
                </div>
              )}

              <div className="rounded-2xl border border-dark-700/60 bg-dark-950/50 px-3.5 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-dark-50">{profile.name}</p>
                    {profile.email && (
                      <p className="mt-0.5 truncate text-[11px] text-dark-400">{profile.email}</p>
                    )}
                  </div>
                  <span className="flex flex-shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Connecté
                  </span>
                </div>

                <div className="mt-3 rounded-xl border border-dark-800 bg-dark-950/80 px-3 py-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-dark-500">
                    Clé d’espace
                  </span>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <code className="select-all break-all font-mono text-[12px] font-bold tracking-wider text-gold-400 sm:text-sm">
                      {formatWorkspaceKey(profile.key)}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopy}
                      aria-label="Copier la clé d’espace"
                      className="flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-dark-700/70 px-2.5 text-[10px] font-bold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5" strokeWidth={3} /> Copié
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Copier
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
                  Cette clé fonctionne comme un compte : saisissez-la dans « J’ai déjà une clé » sur
                  un autre appareil pour retrouver vos projets. Toute personne qui la possède peut
                  ouvrir l’espace · gardez-la privée.
                </p>
              </div>

              <button
                type="button"
                onClick={handleSync}
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-xs font-black text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-[0.99] disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                {busy ? 'Synchronisation en cours…' : 'Synchroniser maintenant'}
              </button>

              <button
                type="button"
                onClick={handleLeave}
                disabled={busy}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dark-700/70 px-4 py-2 text-[11px] font-semibold text-dark-400 transition-colors hover:border-red-400/40 hover:text-red-300 disabled:opacity-40"
              >
                <LogOut className="h-3.5 w-3.5" /> Se déconnecter de cet appareil
              </button>
              <p className="text-center text-[10px] leading-relaxed text-dark-500">
                La déconnexion ne supprime rien : vos projets restent sur cet appareil et dans le
                cloud.
              </p>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-[11px] font-semibold text-red-300"
            >
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default WorkspaceModal;

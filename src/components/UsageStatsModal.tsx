import React, { useEffect, useRef, useState } from 'react';
import { BarChart3, Send, X } from 'lucide-react';
import {
  flushMetrics,
  metricSummary,
  readMetrics,
  readMetricsSettings,
  saveMetricsSettings
} from '../utils/productMetrics';
import { useModalFocus } from '../utils/useModalFocus';

interface UsageStatsModalProps {
  open: boolean;
  onClose: () => void;
}

/** Mesure produit sans coût : compteurs locaux et collecteur auto-hébergé facultatif. */
export const UsageStatsModal: React.FC<UsageStatsModalProps> = ({ open, onClose }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, open);
  const [enabled, setEnabled] = useState(true);
  const [endpoint, setEndpoint] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState(() => metricSummary(readMetrics()));

  useEffect(() => {
    if (!open) return;
    setSummary(metricSummary(readMetrics()));
    const s = readMetricsSettings();
    setEnabled(s.enabled);
    setEndpoint(s.endpoint ?? '');
    setStatus(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const persist = (nextEnabled: boolean, nextEndpoint: string) => {
    saveMetricsSettings({ enabled: nextEnabled, endpoint: nextEndpoint.trim() || null });
    setSummary(metricSummary(readMetrics()));
  };

  const sendNow = async () => {
    setBusy(true);
    setStatus(null);
    persist(enabled, endpoint);
    const ok = await flushMetrics(readMetricsSettings());
    setStatus(
      ok
        ? 'Statistiques envoyées au collecteur.'
        : 'Rien n’a été envoyé : vérifiez l’adresse du collecteur ou les compteurs.'
    );
    setBusy(false);
  };

  return (
    <div
      className="mz-share-modal fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Statistiques d’usage"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-dark-700/70 bg-dark-900 p-5 text-dark-100 shadow-2xl shadow-black/60"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
              <BarChart3 className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
                Mesure produit
              </p>
              <h2 className="text-base font-black tracking-tight text-dark-50">
                Statistiques d’usage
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

        <p className="mt-3 text-[11px] leading-relaxed text-dark-400">
          Compteurs anonymes conservés sur cet appareil (aucun identifiant, aucun service tiers).
          Vous pouvez les envoyer groupés vers votre propre collecteur.
        </p>

        <ul className="mt-3 space-y-1.5">
          {summary.map((row) => (
            <li
              key={row.key}
              className="flex items-center justify-between gap-2 rounded-lg border border-dark-800 bg-dark-950/50 px-2.5 py-1.5 text-[11px]"
            >
              <span className="text-dark-300">{row.label}</span>
              <span className="font-mono font-bold text-gold-400">{row.count}</span>
            </li>
          ))}
        </ul>

        <label className="mt-4 flex items-center gap-2 text-[11px] text-dark-300">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              setEnabled(e.target.checked);
              persist(e.target.checked, endpoint);
            }}
            className="h-3.5 w-3.5 accent-gold-400"
          />
          <span>Collecter les statistiques d’usage sur cet appareil</span>
        </label>

        <label className="mt-3 block">
          <span className="text-[10px] font-semibold text-dark-400">
            Collecteur auto-hébergé (POST JSON groupé, facultatif)
          </span>
          <input
            type="url"
            value={endpoint}
            onChange={(e) => setEndpoint(e.target.value)}
            onBlur={() => persist(enabled, endpoint)}
            placeholder="https://mon-serveur.exemple/stats"
            aria-label="Collecteur auto-hébergé"
            className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-2 text-[11px] text-dark-50 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
          />
        </label>

        {status && (
          <p role="status" className="mt-2.5 text-[10px] font-semibold text-gold-300">
            {status}
          </p>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl border border-dark-700/70 px-3 text-[11px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
          >
            Fermer
          </button>
          <button
            type="button"
            onClick={sendNow}
            disabled={busy || !enabled || !endpoint.trim()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gold-400 px-3 text-[11px] font-bold text-dark-950 transition-colors hover:bg-gold-300 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            {busy ? 'Envoi…' : 'Envoyer maintenant'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default UsageStatsModal;

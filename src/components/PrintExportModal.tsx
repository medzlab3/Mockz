import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModalFocus } from '../utils/useModalFocus';
import {
  AlertTriangle,
  BookOpen,
  Camera,
  Download,
  FileDown,
  Layers,
  Scissors,
  X
} from 'lucide-react';
import { BookSettings, PageSlot } from '../types';
import { printSize } from '../print/printFormat';
import { impositionSheets, montageInfo } from '../print/imposition';
import { downloadDataUrl, exportFileStem } from '../print/printExporters';

export type ViewPreset = 'current' | 'cover' | 'spread' | 'detail';
export type BleedMm = 0 | 3 | 5;

interface PrintExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: BookSettings;
  pages: PageSlot[];
  projectName?: string;
  onCaptureView: (preset: ViewPreset) => Promise<string | null>;
  onExportLivretPdf: (opts: {
    bleedMm: BleedMm;
    cropMarks: boolean;
    onProgress: (done: number, total: number) => void;
  }) => Promise<{ filename: string; pageCount: number; widthMm: number; heightMm: number } | null>;
  onExportMontage: (
    onProgress: (done: number, total: number) => void
  ) => Promise<{ filename: string; sheets: number } | null>;
}

const VIEW_PRESETS: Array<{ id: ViewPreset; label: string; hint: string }> = [
  { id: 'current', label: 'Vue actuelle', hint: 'La caméra et l’ouverture en cours.' },
  { id: 'cover', label: 'Couverture', hint: 'Livre fermé sur la première de couverture.' },
  { id: 'spread', label: 'Double page ouverte', hint: 'Ouvert à plat sur les pages 2 · 3.' },
  { id: 'detail', label: 'Détail', hint: 'Gros plan rapproché sur la double page.' }
];

const BLEEDS: Array<{ mm: BleedMm; label: string }> = [
  { mm: 0, label: 'Sans (0 mm)' },
  { mm: 3, label: '3 mm' },
  { mm: 5, label: '5 mm' }
];

export const PrintExportModal: React.FC<PrintExportModalProps> = ({
  isOpen,
  onClose,
  settings,
  pages,
  projectName,
  onCaptureView,
  onExportLivretPdf,
  onExportMontage
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useModalFocus(modalRef, isOpen, { onEscape: onClose });
  const [bleed, setBleed] = useState<BleedMm>(3);
  const [cropMarks, setCropMarks] = useState(true);
  const [views, setViews] = useState<Partial<Record<ViewPreset, string>>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setNotice('');
      setError('');
      setBusy(null);
      setProgress(null);
    }
  }, [isOpen]);

  const sheets = useMemo(() => impositionSheets(pages.length), [pages.length]);
  const info = useMemo(() => montageInfo(pages.length), [pages.length]);
  const size = printSize(settings.format);
  const montageOk = sheets.length > 0;

  const handleCapture = async (preset: ViewPreset) => {
    if (busy) return;
    setBusy(`view:${preset}`);
    setError('');
    setNotice('');
    try {
      const url = await onCaptureView(preset);
      if (url) {
        setViews((prev) => ({ ...prev, [preset]: url }));
        setNotice('Vue capturée : téléchargez-la en PNG ou capturez une autre vue.');
      } else {
        setError('Capture impossible : le rendu 3D n’est pas prêt.');
      }
    } catch {
      setError('Capture impossible : le rendu 3D n’a pas répondu.');
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadView = (preset: ViewPreset) => {
    const url = views[preset];
    if (!url) return;
    downloadDataUrl(url, `${exportFileStem(`vue-${preset}`, projectName || 'livret')}.png`);
  };

  const handlePdf = async () => {
    if (busy) return;
    setBusy('pdf');
    setError('');
    setNotice('');
    setProgress({ done: 0, total: pages.length });
    try {
      const res = await onExportLivretPdf({
        bleedMm: bleed,
        cropMarks,
        onProgress: (done, total) => setProgress({ done, total })
      });
      if (res) {
        setNotice(
          `Livret PDF exporté : ${res.pageCount} pages, ${res.widthMm} × ${res.heightMm} mm (fond perdu ${bleed} mm${
            cropMarks ? ', traits de coupe' : ''
          }).`
        );
      } else {
        setError('Export PDF impossible.');
      }
    } catch (e) {
      setError(`Export PDF impossible : ${e instanceof Error ? e.message : 'erreur inconnue'}.`);
    } finally {
      setBusy(null);
      setProgress(null);
    }
  };

  const handleMontage = async () => {
    if (busy || !montageOk) return;
    setBusy('montage');
    setError('');
    setNotice('');
    setProgress({ done: 0, total: sheets.length });
    try {
      const res = await onExportMontage((done, total) => setProgress({ done, total }));
      if (res) {
        setNotice(`Plan de montage exporté : ${res.sheets} feuille${res.sheets > 1 ? 's' : ''} (recto / verso).`);
      } else {
        setError('Génération du plan de montage impossible.');
      }
    } catch (e) {
      setError(`Plan de montage impossible : ${e instanceof Error ? e.message : 'erreur inconnue'}.`);
    } finally {
      setBusy(null);
      setProgress(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pt-export-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-dark-700/80 bg-dark-900 shadow-2xl shadow-black"
      >
        <div className="flex items-center justify-between border-b border-dark-700/60 p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-400/25 bg-gold-400/10 text-gold-400">
              <FileDown className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="pt-export-title" className="pz-title text-base font-bold text-dark-50">
                Exporter le livret
              </h3>
              <p className="text-xs text-dark-400">
                Vues 3D en PNG, PDF prêt à imprimer, plan de montage.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={!!busy}
            aria-label="Fermer"
            className="rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5 custom-scrollbar">
          {/* Vues 3D */}
          <section className="rounded-xl border border-dark-700/70 bg-dark-850/70 p-3">
            <div className="mb-2 flex items-center gap-2">
              <Camera className="h-4 w-4 text-gold-400" aria-hidden="true" />
              <h4 className="text-xs font-bold text-dark-100">Vues 3D en PNG</h4>
              <span className="ml-auto text-[10px] text-dark-400">
                La caméra revient à votre vue après la capture.
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {VIEW_PRESETS.map((preset) => {
                const url = views[preset.id];
                const capturing = busy === `view:${preset.id}`;
                return (
                  <div
                    key={preset.id}
                    className="flex flex-col gap-1.5 rounded-xl border border-dark-700/70 bg-dark-900 p-2"
                  >
                    <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-dark-800 bg-dark-950">
                      {url ? (
                        <img src={url} alt={`Vue ${preset.label}`} className="h-full w-full object-cover" />
                      ) : (
                        <BookOpen className="h-5 w-5 text-dark-600" aria-hidden="true" />
                      )}
                    </div>
                    <span className="text-[10px] font-bold text-dark-100">{preset.label}</span>
                    <span className="text-[10px] leading-snug text-dark-400">{preset.hint}</span>
                    <div className="mt-auto flex gap-1">
                      <button
                        type="button"
                        onClick={() => handleCapture(preset.id)}
                        disabled={!!busy}
                        className="flex-1 rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 py-1 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-45"
                      >
                        {capturing ? 'Capture…' : url ? 'Reprendre' : 'Capturer'}
                      </button>
                      {url && (
                        <button
                          type="button"
                          onClick={() => handleDownloadView(preset.id)}
                          aria-label={`Télécharger la vue ${preset.label} en PNG`}
                          title="Télécharger en PNG"
                          className="flex h-6 w-7 items-center justify-center rounded-lg border border-dark-700/80 text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-300"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* PDF du livret */}
          <section className="rounded-xl border border-dark-700/70 bg-dark-850/70 p-3">
            <div className="mb-2 flex items-center gap-2">
              <FileDown className="h-4 w-4 text-gold-400" aria-hidden="true" />
              <h4 className="text-xs font-bold text-dark-100">Livret PDF prêt à imprimer</h4>
              <span className="ml-auto font-mono text-[10px] text-dark-400">
                {pages.length} pages · {size.label} · 150 dpi
              </span>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <span className="mb-1 block text-[10px] font-semibold text-dark-400">Fond perdu</span>
                <div className="flex gap-1" role="group" aria-label="Fond perdu">
                  {BLEEDS.map((b) => (
                    <button
                      key={b.mm}
                      type="button"
                      onClick={() => setBleed(b.mm)}
                      aria-pressed={bleed === b.mm}
                      className={`rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                        bleed === b.mm
                          ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                          : 'border-dark-700/70 bg-dark-900 text-dark-300 hover:border-dark-500'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 pb-1 text-[11px] text-dark-300">
                <input
                  type="checkbox"
                  checked={cropMarks}
                  onChange={(e) => setCropMarks(e.target.checked)}
                  className="h-3.5 w-3.5 accent-gold-400"
                />
                <Scissors className="h-3 w-3 text-dark-400" aria-hidden="true" />
                Traits de coupe
              </label>
            </div>
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-400/30 bg-amber-400/[0.06] px-2.5 py-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-300" aria-hidden="true" />
              <p className="text-[10px] leading-relaxed text-amber-200/90">
                <strong>Avertissement CMJN :</strong> ce PDF est en RVB, sans profil ICC. La
                conversion en CMJN (et le profil de l’imprimeur) reste à faire avant tirage ;
                prévoyez un BAT couleur avec votre imprimeur.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePdf}
              disabled={!!busy}
              className="mt-2.5 w-full rounded-xl bg-gold-400 px-4 py-2.5 text-xs font-bold text-dark-950 shadow-md shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-[0.99] disabled:opacity-50"
            >
              {busy === 'pdf' && progress
                ? `Génération du PDF… ${progress.done} / ${progress.total}`
                : 'Télécharger le livret PDF'}
            </button>
          </section>

          {/* Plan de montage */}
          <section className="rounded-xl border border-dark-700/70 bg-dark-850/70 p-3">
            <div className="mb-2 flex items-center gap-2">
              <Layers className="h-4 w-4 text-gold-400" aria-hidden="true" />
              <h4 className="text-xs font-bold text-dark-100">Plan de montage (imposition)</h4>
            </div>
            {montageOk ? (
              <p className="text-[11px] leading-relaxed text-dark-300">
                {info.sheets} feuille{info.sheets > 1 ? 's' : ''} recto / verso ·{' '}
                {info.folds} pli central · {info.stitches} points d’agrafage · rognage{' '}
                {info.trimMm} mm. Chaque feuille est dessinée avec ses pages imposées, son pli et
                les consignes de retournement.
              </p>
            ) : (
              <p className="rounded-lg border border-amber-400/30 bg-amber-400/[0.06] px-2.5 py-2 text-[11px] leading-relaxed text-amber-200/90">
                Le plan de montage demande un nombre de pages multiple de 4 (4, 8, 12…). Le
                livret en compte {pages.length}.
              </p>
            )}
            <button
              type="button"
              onClick={handleMontage}
              disabled={!!busy || !montageOk}
              className="mt-2.5 w-full rounded-xl border border-gold-400/40 bg-gold-400/10 px-4 py-2.5 text-xs font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-45"
            >
              {busy === 'montage' && progress
                ? `Génération du plan… ${progress.done} / ${progress.total}`
                : 'Télécharger le plan de montage (PDF)'}
            </button>
          </section>

          {notice && (
            <p
              role="status"
              className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-[11px] leading-snug text-emerald-300"
            >
              {notice}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-[11px] leading-snug text-red-300"
            >
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default PrintExportModal;

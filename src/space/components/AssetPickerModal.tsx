import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Upload, X } from 'lucide-react';
import { AssetMeta } from '../types';
import { CHECKER_STYLE } from './uiStyles';
import { useModalFocus } from '../../utils/useModalFocus';

interface AssetPickerModalProps {
  open: boolean;
  assets: AssetMeta[];
  assetData: Record<string, string>;
  onPick: (assetId: string) => void;
  onClose: () => void;
  onImport: (files: File[]) => Promise<void> | void;
}

export const AssetPickerModal: React.FC<AssetPickerModalProps> = ({
  open,
  assets,
  assetData,
  onPick,
  onClose,
  onImport
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, open, { onEscape: onClose });

  if (!open) return null;

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setBusy(true);
    try {
      await onImport(files);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title-assetpicker"
        className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-dark-700/80 bg-dark-900 shadow-2xl shadow-black"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-dark-800/70 p-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/10 text-gold-400">
              <ImageIcon className="h-4 w-4" />
            </div>
            <div>
              <h3 id="modal-title-assetpicker" className="text-sm font-bold text-dark-50">Choisir un visuel</h3>
              <p className="text-[10px] text-dark-400">
                Le PNG transparent est conservé tel quel.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Import */}
        <div className="flex items-center justify-between gap-3 border-b border-dark-800/70 px-4 py-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gold-400 px-3 py-2 text-[11px] font-bold text-dark-950 transition-colors hover:bg-gold-300 disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            {busy ? 'Import en cours…' : 'Importer une image ou un PDF'}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,application/pdf,.svg"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              e.currentTarget.value = '';
              handleFiles(files);
            }}
          />
          <span className="text-[10px] text-dark-400">PNG · JPG · WebP · SVG · PDF</span>
        </div>

        {/* Grille */}
        <div className="custom-scrollbar flex-1 overflow-y-auto p-4">
          {assets.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-dark-700/70 bg-dark-950/60 text-dark-400">
                <ImageIcon className="h-5 w-5" />
              </div>
              <p className="text-sm font-bold text-dark-200">Aucun visuel pour l'instant</p>
              <p className="max-w-[260px] text-[11px] leading-relaxed text-dark-400">
                Importez un design (PNG avec transparence recommandé, JPG, WebP) ou un PDF
                multi-pages : chaque page devient un visuel.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {assets.map((asset) => {
                const dataUrl = assetData[asset.id];
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => onPick(asset.id)}
                    className="group overflow-hidden rounded-xl border border-dark-700/70 bg-dark-950/60 text-left transition-colors hover:border-gold-400/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400"
                  >
                    <div className="aspect-square w-full" style={CHECKER_STYLE}>
                      {dataUrl ? (
                        <img
                          src={dataUrl}
                          alt={asset.name}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-dark-600">
                          <ImageIcon className="h-6 w-6" />
                        </div>
                      )}
                    </div>
                    <div className="p-2">
                      <p className="truncate text-[10px] font-semibold text-dark-200">
                        {asset.name}
                      </p>
                      <p className="text-[10px] text-dark-400">
                        {asset.width}×{asset.height}
                        {asset.hasAlpha ? ' · alpha' : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AssetPickerModal;

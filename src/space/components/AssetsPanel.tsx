import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Trash2, Upload, CheckCircle2 } from 'lucide-react';
import { AssetMeta, SpaceProject } from '../types';
import { assignAssetsFromPanel } from '../geometry/panels';
import { CHECKER_STYLE } from './uiStyles';

interface AssetsPanelProps {
  project: SpaceProject;
  mutateProject: (updater: (p: SpaceProject) => SpaceProject) => void;
  assetData: Record<string, string>;
  importFiles: (files: File[]) => Promise<AssetMeta[]>;
  removeAsset: (id: string) => void;
  selectedPanelId: string | null;
}

export const AssetsPanel: React.FC<AssetsPanelProps> = ({
  project,
  mutateProject,
  assetData,
  importFiles,
  removeAsset,
  selectedPanelId
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const flash = (msg: string) => {
    setMessage(msg);
    window.setTimeout(() => setMessage((cur) => (cur === msg ? null : cur)), 3000);
  };

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setBusy(true);
    try {
      const metas = await importFiles(files);
      if (metas.length === 0) {
        flash('Aucun visuel importable dans ces fichiers.');
        return;
      }
      if (selectedPanelId) {
        mutateProject((prev) => ({
          ...prev,
          runs: assignAssetsFromPanel(
            prev.runs,
            selectedPanelId,
            metas.map((m) => m.id)
          )
        }));
        flash(
          metas.length > 1
            ? `${metas.length} visuels importés et assignés à partir du panneau sélectionné.`
            : 'Visuel importé et assigné au panneau sélectionné.'
        );
      } else {
        flash(
          metas.length > 1
            ? `${metas.length} visuels ajoutés à la bibliothèque.`
            : 'Visuel ajouté à la bibliothèque.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const assignToSelected = (assetId: string) => {
    if (!selectedPanelId) return;
    mutateProject((prev) => ({
      ...prev,
      runs: assignAssetsFromPanel(prev.runs, selectedPanelId, [assetId])
    }));
    flash('Visuel appliqué au panneau sélectionné.');
  };

  const usageCount = (assetId: string) =>
    project.runs.reduce(
      (acc, run) =>
        acc +
        run.panels.filter(
          (p) => p.visual?.assetId === assetId || p.outerVisual?.assetId === assetId
        ).length,
      0
    );

  return (
    <div className="flex flex-col">
      <div className="border-b border-dark-700/60 p-5">
        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
          Bibliothèque
        </span>
        <h2 className="mt-1.5 text-lg font-bold tracking-tight text-dark-50">Visuels</h2>
        <p className="mt-1 text-xs leading-relaxed text-dark-400">
          Importez vos designs (PNG alpha, JPG, WebP) ou un PDF. Survolez la 3D et déposez
          directement une image sur un panneau.
        </p>
      </div>

      <div className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95 disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            {busy ? 'Import en cours…' : 'Importer des visuels'}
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
        </div>
        <p className="text-[10px] leading-relaxed text-dark-500">
          PNG · JPG · WebP · SVG · PDF multi-pages. Les images sont conservées en local dans le
          navigateur ; la transparence est préservée.
        </p>

        {message && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[10px] font-semibold text-emerald-300">
            {message}
          </div>
        )}

        {selectedPanelId && (
          <div className="rounded-xl border border-gold-400/25 bg-gold-400/[0.06] px-3 py-2 text-[10px] leading-relaxed text-gold-400/90">
            Un panneau est sélectionné : « Appliquer » l'assigne directement (un PDF remplit les
            panneaux suivants dans l'ordre).
          </div>
        )}

        {project.assets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-dark-600 bg-dark-950/40 p-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-dark-700/70 bg-dark-950/60 text-dark-500">
              <ImageIcon className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-bold text-dark-200">Bibliothèque vide</p>
            <p className="mt-1 text-[11px] leading-relaxed text-dark-400">
              Importez vos visuels pour commencer à habiller les panneaux.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {project.assets.map((asset) => {
              const dataUrl = assetData[asset.id];
              const used = usageCount(asset.id);
              return (
                <div
                  key={asset.id}
                  className="overflow-hidden rounded-2xl border border-dark-700/70 bg-dark-950/50"
                >
                  <div className="relative aspect-square w-full" style={CHECKER_STYLE}>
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
                    {used > 0 && (
                      <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded-full border border-gold-400/30 bg-dark-950/85 px-1.5 py-0.5 text-[9px] font-bold text-gold-400">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        {used}
                      </span>
                    )}
                  </div>
                  <div className="p-2">
                    <p className="truncate text-[10px] font-semibold text-dark-200" title={asset.name}>
                      {asset.name}
                    </p>
                    <p className="mt-0.5 text-[9px] text-dark-500">
                      {asset.width}×{asset.height}
                      {asset.hasAlpha ? ' · alpha' : ''}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5">
                      {selectedPanelId && (
                        <button
                          type="button"
                          onClick={() => assignToSelected(asset.id)}
                          className="flex-1 rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 py-1.5 text-[9px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
                        >
                          Appliquer
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeAsset(asset.id)}
                        title="Supprimer ce visuel"
                        className="rounded-lg border border-dark-700/70 p-1.5 text-dark-400 transition-colors hover:border-red-500/40 hover:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default AssetsPanel;

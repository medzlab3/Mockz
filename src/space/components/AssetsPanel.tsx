import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { AssetMeta, SpaceProject } from '../types';
import { assignAssetsFromPanel } from '../geometry/panels';
import { CHECKER_STYLE } from './uiStyles';
import { Collapsible } from './Collapsible';
import { SidebarHeader } from './SidebarHeader';
import {
  assetsWeight,
  assetUsage,
  duplicateAssetGroups,
  formatBytes,
  replaceAssetIds,
  unusedAssets
} from '../assetsMaintenance';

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
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [purgeConfirm, setPurgeConfirm] = useState(false);
  const assetDataRef = assetData;
  const usage = useMemo(() => assetUsage(project), [project]);
  const unused = useMemo(() => unusedAssets(project), [project]);
  const unusedBytes = useMemo(
    () => assetsWeight(assetDataRef, unused.map((a) => a.id)),
    [assetDataRef, unused]
  );
  const duplicateGroups = useMemo(
    () => duplicateAssetGroups(project.assets, assetDataRef),
    [project.assets, assetDataRef]
  );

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

  const usageCount = (assetId: string) => usage[assetId] ?? 0;

  const purgeUnused = () => {
    const ids = unused.map((a) => a.id);
    ids.forEach((id) => removeAsset(id));
    setPurgeConfirm(false);
    flash(
      `${ids.length} visuel${ids.length > 1 ? 's' : ''} inutilisé${ids.length > 1 ? 's' : ''} purgé${ids.length > 1 ? 's' : ''}.`
    );
  };

  const mergeDuplicates = (group: AssetMeta[]) => {
    const [keep, ...rest] = group;
    if (!keep || rest.length === 0) return;
    const mapping: Record<string, string> = {};
    for (const dup of rest) mapping[dup.id] = keep.id;
    mutateProject((prev) => replaceAssetIds(prev, mapping));
    rest.forEach((dup) => removeAsset(dup.id));
    flash(`Doublons fusionnés : les références pointent vers « ${keep.name} ».`);
  };

  // Un seul compteur pour tout le panneau : en-tête, section et état vide
  // lisent la même valeur, ils ne peuvent plus se contredire.
  const assetCount = project.assets.length;
  const assetLabel = `${assetCount} visuel${assetCount > 1 ? 's' : ''}`;

  return (
    <div className="flex flex-col">
      <SidebarHeader
        eyebrow="Bibliothèque"
        title="Visuels"
        meta={assetCount > 0 ? `${assetCount}` : undefined}
        description="PNG transparent, JPG, WebP, SVG ou PDF multi-pages · conservés sur cet appareil."
      />

      <div className="space-y-3 p-4">
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95 disabled:opacity-60"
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
        <p className="text-[10px] leading-relaxed text-dark-400">
          Astuce : glissez un fichier directement sur un panneau dans la 3D pour l'y appliquer.
        </p>

        {message && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2 rounded-xl border border-gold-400/20 bg-gold-400/[0.06] px-3 py-2 text-[10px] leading-relaxed text-dark-200"
          >
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
            <span>{message}</span>
          </div>
        )}

        {selectedPanelId && (
          <div className="rounded-xl border border-dark-800 bg-dark-950/50 px-3 py-2 text-[10px] leading-relaxed text-dark-400">
            <span className="font-semibold text-gold-400">Panneau sélectionné</span> · « Appliquer »
            l'assigne directement (un PDF remplit les panneaux suivants dans l'ordre).
          </div>
        )}

        {(unused.length > 0 || duplicateGroups.length > 0) && (
          <div className="rounded-xl border border-dark-800 bg-dark-950/50 p-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-dark-300">
              Entretien de la bibliothèque
            </span>
            {unused.length > 0 && (
              <div className="mt-2">
                <p className="text-[10px] leading-relaxed text-dark-400">
                  {unused.length} visuel{unused.length > 1 ? 's' : ''} sans utilisation (
                  {formatBytes(unusedBytes)}).
                </p>
                {purgeConfirm ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={purgeUnused}
                      className="h-7 rounded-lg bg-red-500/80 px-2.5 text-[10px] font-bold text-white transition-colors hover:bg-red-500"
                    >
                      Confirmer la purge
                    </button>
                    <button
                      type="button"
                      onClick={() => setPurgeConfirm(false)}
                      className="h-7 rounded-lg border border-dark-700/70 px-2.5 text-[10px] font-semibold text-dark-300 hover:text-dark-100"
                    >
                      Annuler
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPurgeConfirm(true)}
                    className="mt-1.5 h-7 rounded-lg border border-gold-400/40 bg-gold-400/10 px-2.5 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
                  >
                    Purger les inutilisés
                  </button>
                )}
              </div>
            )}
            {duplicateGroups.length > 0 && (
              <div className="mt-2.5 space-y-1.5">
                {duplicateGroups.map((group) => (
                  <div
                    key={group.map((g) => g.id).join('-')}
                    className="flex items-center justify-between gap-2 rounded-lg border border-dark-800 bg-dark-950/60 px-2 py-1.5"
                  >
                    <span className="min-w-0 flex-1 truncate text-[10px] text-dark-300">
                      {group.length} doublons · « {group[0].name} »
                    </span>
                    <button
                      type="button"
                      onClick={() => mergeDuplicates(group)}
                      className="h-7 flex-shrink-0 rounded-lg border border-dark-700/70 px-2 text-[10px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                    >
                      Fusionner
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <Collapsible
          title="Bibliothèque"
          summary={assetCount === 0 ? 'Vide · importez un visuel' : assetLabel}
          defaultOpen
        >
        {assetCount === 0 ? (
          <div className="rounded-2xl border border-dashed border-dark-700/70 bg-dark-950/40 p-5 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-dark-800 bg-dark-950/60 text-dark-400">
              <ImageIcon className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-bold text-dark-200">Bibliothèque vide</p>
            <p className="mt-1 text-[11px] leading-relaxed text-dark-400">
              Importez vos visuels pour commencer à habiller les panneaux.
            </p>
          </div>
        ) : (
          <>
          <p className="mb-2.5 text-[10px] leading-relaxed text-dark-400">
            {assetLabel} dans la bibliothèque · le badge sur une vignette indique le nombre de
            références qui l’utilisent (panneaux, portes, meubles, stands…).
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {project.assets.map((asset) => {
              const dataUrl = assetData[asset.id];
              const used = usageCount(asset.id);
              const confirming = confirmId === asset.id;
              return (
                <div
                  key={asset.id}
                  className="group overflow-hidden rounded-xl border border-dark-800 bg-dark-950/50 transition-colors hover:border-dark-600"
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
                      <span
                        className="absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded-full border border-gold-400/25 bg-dark-950/85 px-1.5 py-0.5 text-[10px] font-bold text-gold-400"
                        title={`Utilisé sur ${used} panneau${used > 1 ? 'x' : ''}`}
                        aria-label={`Utilisé sur ${used} panneau${used > 1 ? 'x' : ''}`}
                      >
                        <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                        {used}
                      </span>
                    )}
                  </div>
                  <div className="p-2">
                    <p
                      className="truncate text-[11px] font-semibold text-dark-200"
                      title={asset.name}
                    >
                      {asset.name}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-dark-400">
                      {asset.width}×{asset.height}
                      {asset.hasAlpha ? ' · alpha' : ''}
                    </p>
                    {confirming ? (
                      <div className="mt-2 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            removeAsset(asset.id);
                            setConfirmId(null);
                          }}
                          className="flex-1 rounded-lg border border-red-500/40 bg-red-500/15 px-2 py-1.5 text-[10px] font-bold text-red-300 transition-colors hover:bg-red-500/25"
                        >
                          Supprimer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="flex-1 rounded-lg border border-dark-700/70 px-2 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <div className="mt-2 flex items-center gap-1.5">
                        {selectedPanelId && (
                          <button
                            type="button"
                            onClick={() => assignToSelected(asset.id)}
                            className="flex-1 rounded-lg border border-gold-400/35 bg-gold-400/10 px-2 py-1.5 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
                          >
                            Appliquer
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmId(asset.id)}
                          title="Supprimer ce visuel"
                          aria-label={`Supprimer ${asset.name}`}
                          className={`rounded-lg border border-dark-800 p-1.5 text-dark-400 transition-colors hover:border-red-500/40 hover:text-red-400 ${
                            selectedPanelId ? '' : 'flex-1 flex justify-center'
                          }`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          </>
        )}
        </Collapsible>
      </div>
    </div>
  );
};

export default AssetsPanel;

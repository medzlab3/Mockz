import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModalFocus } from '../utils/useModalFocus';
import { LayoutTemplate, Save, Trash2, X } from 'lucide-react';
import { PageFormat, PageTemplateLayoutId, PageTemplateValues, PageTone } from '../types';
import {
  DEFAULT_TEMPLATE_VALUES,
  PAGE_TEMPLATES,
  SavedPageTemplate,
  deletePageTemplate,
  getTemplateDef,
  loadSavedPageTemplates,
  renderPageTemplateSvg,
  sanitizeTemplateValues,
  savePageTemplate,
  svgToDataUrl
} from '../print/pageTemplates';

interface PrintTemplatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  format: PageFormat;
  /** Page proposée par défaut (1 à pageCount). */
  defaultPageIndex: number;
  pageCount: number;
  onApply: (
    layoutId: PageTemplateLayoutId,
    values: PageTemplateValues,
    targetPage: number,
    customName?: string
  ) => void;
}

const ACCENTS = ['#ffc300', '#1b1814', '#fbf8f0', '#c0392b', '#1e3a8a', '#2f7d46'];
const TONES: Array<{ id: PageTone; label: string }> = [
  { id: 'light', label: 'Clair' },
  { id: 'dark', label: 'Sombre' },
  { id: 'kraft', label: 'Kraft' }
];

type Selection = { kind: 'builtin'; layoutId: PageTemplateLayoutId } | { kind: 'saved'; id: string };

export const PrintTemplatesModal: React.FC<PrintTemplatesModalProps> = ({
  isOpen,
  onClose,
  format,
  defaultPageIndex,
  pageCount,
  onApply
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useModalFocus(modalRef, isOpen, { onEscape: onClose });
  const [saved, setSaved] = useState<SavedPageTemplate[]>(() => loadSavedPageTemplates());
  const [selection, setSelection] = useState<Selection>({ kind: 'builtin', layoutId: 'cover' });
  const [values, setValues] = useState<PageTemplateValues>(() => ({ ...DEFAULT_TEMPLATE_VALUES.cover }));
  const [targetPage, setTargetPage] = useState<number>(defaultPageIndex);
  const [savedName, setSavedName] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSaved(loadSavedPageTemplates());
    setTargetPage(Math.min(Math.max(1, defaultPageIndex), Math.max(1, pageCount)));
    setNotice('');
  }, [isOpen, defaultPageIndex, pageCount]);

  const layoutId: PageTemplateLayoutId = selection.kind === 'builtin' ? selection.layoutId : getSavedLayout(saved, selection.id);
  const def = getTemplateDef(layoutId);
  const customName =
    selection.kind === 'saved' ? saved.find((t) => t.id === selection.id)?.name : undefined;

  const preview = useMemo(
    () => svgToDataUrl(renderPageTemplateSvg(layoutId, values, format)),
    [layoutId, values, format]
  );

  const pickBuiltin = (id: PageTemplateLayoutId) => {
    setSelection({ kind: 'builtin', layoutId: id });
    setValues({ ...DEFAULT_TEMPLATE_VALUES[id] });
    setSavedName('');
    setNotice('');
  };

  const pickSaved = (tpl: SavedPageTemplate) => {
    setSelection({ kind: 'saved', id: tpl.id });
    setValues({ ...tpl.values });
    setSavedName(tpl.name);
    setNotice('');
  };

  const patch = (p: Partial<PageTemplateValues>) => setValues((prev) => ({ ...prev, ...p }));

  const handleSaveCustom = () => {
    const list = savePageTemplate({
      name: savedName || `${def.label} personnalisé`,
      layoutId,
      values
    });
    setSaved(list);
    setNotice(`Modèle « ${(savedName || def.label).trim()} » enregistré (réutilisable dans tous les projets).`);
  };

  const handleDeleteSaved = (id: string) => {
    const list = deletePageTemplate(id);
    setSaved(list);
    if (selection.kind === 'saved' && selection.id === id) pickBuiltin('cover');
    setNotice('Modèle supprimé.');
  };

  const handleApply = () => {
    const target = Math.min(Math.max(1, targetPage), Math.max(1, pageCount));
    const clean = sanitizeTemplateValues(layoutId, values);
    onApply(layoutId, clean, target, customName);
    setNotice(`Modèle « ${customName || def.label} » appliqué à la page ${target}.`);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pt-templates-title"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-dark-700/80 bg-dark-900 shadow-2xl shadow-black"
      >
        <div className="flex items-center justify-between border-b border-dark-700/60 bg-dark-900 p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-400/25 bg-gold-400/10 text-gold-400">
              <LayoutTemplate className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="pt-templates-title" className="pz-title text-base font-bold text-dark-50">
                Modèles de pages
              </h3>
              <p className="text-xs text-dark-400">
                Gabarits prêts à l’emploi, enregistrables comme modèles personnalisés.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:grid-cols-[250px_minmax(0,1fr)] sm:p-5 custom-scrollbar">
          {/* Galerie */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-dark-400">
              Modèles intégrés
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {PAGE_TEMPLATES.map((tpl) => {
                const active = selection.kind === 'builtin' && selection.layoutId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => pickBuiltin(tpl.id)}
                    aria-pressed={active}
                    title={tpl.description}
                    className={`rounded-xl border px-2 py-2 text-left text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                        : 'border-dark-700/70 bg-dark-850 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                    }`}
                  >
                    {tpl.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-dark-400">
                Mes modèles
              </span>
              {saved.length === 0 ? (
                <p className="mt-1.5 rounded-xl border border-dashed border-dark-700/60 px-2.5 py-2 text-[10px] leading-relaxed text-dark-400">
                  Enregistrez un modèle ci-contre pour le retrouver dans tous vos projets.
                </p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {saved.map((tpl) => {
                    const active = selection.kind === 'saved' && selection.id === tpl.id;
                    return (
                      <li key={tpl.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => pickSaved(tpl)}
                          aria-pressed={active}
                          className={`min-w-0 flex-1 rounded-lg border px-2 py-1.5 text-left text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                              : 'border-dark-700/70 bg-dark-850 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                          }`}
                        >
                          <span className="block truncate">{tpl.name}</span>
                          <span className="block text-[10px] font-normal text-dark-400">
                            {getTemplateDef(tpl.layoutId).label}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSaved(tpl.id)}
                          aria-label={`Supprimer le modèle ${tpl.name}`}
                          className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-dark-400 transition-colors hover:bg-red-500/10 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Édition + aperçu */}
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-28 flex-shrink-0 overflow-hidden rounded-xl border border-dark-700/80 bg-dark-950">
                <img src={preview} alt={`Aperçu du modèle ${customName || def.label}`} className="block h-auto w-full" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <span className="block text-xs font-bold text-dark-100">
                  {customName ? `${customName} · ${def.label}` : def.label}
                </span>
                <p className="text-[11px] leading-relaxed text-dark-400">{def.description}</p>
                {def.supportsImages && (
                  <p className="text-[11px] leading-relaxed text-gold-400/80">
                    Ajoutez ensuite 1 à 4 images avec « Design » sur la page.
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {def.fields.map((field) => (
                <label key={field.key} className={field.multiline ? 'sm:col-span-2' : ''}>
                  <span className="mb-1 block text-[10px] font-semibold text-dark-400">{field.label}</span>
                  {field.multiline ? (
                    <textarea
                      rows={3}
                      value={values[field.key]}
                      onChange={(e) => patch({ [field.key]: e.target.value })}
                      placeholder={field.placeholder}
                      aria-label={field.label}
                      className="w-full resize-none rounded-xl border border-dark-700/80 bg-dark-850 px-2.5 py-2 text-xs text-dark-100 outline-none placeholder:text-dark-500 focus:border-gold-400"
                    />
                  ) : (
                    <input
                      type="text"
                      value={values[field.key]}
                      onChange={(e) => patch({ [field.key]: e.target.value })}
                      placeholder={field.placeholder}
                      aria-label={field.label}
                      className="w-full rounded-xl border border-dark-700/80 bg-dark-850 px-2.5 py-2 text-xs text-dark-100 outline-none placeholder:text-dark-500 focus:border-gold-400"
                    />
                  )}
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <span className="mb-1 block text-[10px] font-semibold text-dark-400">Couleur d’accent</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={values.accent}
                    onChange={(e) => patch({ accent: e.target.value })}
                    aria-label="Couleur d’accent du modèle"
                    className="h-7 w-9 cursor-pointer rounded border border-dark-700 bg-dark-850 p-0.5"
                  />
                  {ACCENTS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => patch({ accent: hex })}
                      aria-label={`Accent ${hex}`}
                      aria-pressed={values.accent === hex}
                      className={`h-6 w-6 rounded-md border transition-transform ${
                        values.accent === hex ? 'border-gold-400 scale-110' : 'border-dark-600'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <span className="mb-1 block text-[10px] font-semibold text-dark-400">Fond de page</span>
                <div className="flex gap-1.5" role="group" aria-label="Fond de page">
                  {TONES.map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => patch({ tone: tone.id })}
                      aria-pressed={values.tone === tone.id}
                      className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                        values.tone === tone.id
                          ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                          : 'border-dark-700/70 bg-dark-850 text-dark-300 hover:border-dark-500'
                      }`}
                    >
                      {tone.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-dark-700/70 bg-dark-850/70 p-3">
              <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-[150px] flex-1">
                  <span className="mb-1 block text-[10px] font-semibold text-dark-400">
                    Appliquer à la page
                  </span>
                  <select
                    value={targetPage}
                    onChange={(e) => setTargetPage(Number(e.target.value))}
                    aria-label="Page de destination"
                    className="w-full rounded-xl border border-dark-700/80 bg-dark-900 px-2.5 py-2 text-xs text-dark-100 outline-none focus:border-gold-400"
                  >
                    {Array.from({ length: Math.max(1, pageCount) }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        Page {n}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={handleApply}
                  className="rounded-xl bg-gold-400 px-4 py-2 text-xs font-bold text-dark-950 shadow-md shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95"
                >
                  Appliquer le modèle
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap items-end gap-2 border-t border-dark-700/60 pt-2.5">
                <label className="min-w-[150px] flex-1">
                  <span className="mb-1 block text-[10px] font-semibold text-dark-400">
                    Nom du modèle à enregistrer
                  </span>
                  <input
                    type="text"
                    value={savedName}
                    onChange={(e) => setSavedName(e.target.value.slice(0, 40))}
                    placeholder={`Ex. ${def.label} — charte salon`}
                    aria-label="Nom du modèle à enregistrer"
                    className="w-full rounded-xl border border-dark-700/80 bg-dark-900 px-2.5 py-2 text-xs text-dark-100 outline-none placeholder:text-dark-500 focus:border-gold-400"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleSaveCustom}
                  className="flex items-center gap-1.5 rounded-xl border border-dark-700/80 bg-dark-800 px-3 py-2 text-xs font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-300"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Enregistrer le modèle
                </button>
              </div>
            </div>

            {notice && (
              <p
                role="status"
                className="rounded-lg border border-gold-400/25 bg-gold-400/[0.06] px-2.5 py-1.5 text-[11px] leading-snug text-gold-400/90"
              >
                {notice}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

function getSavedLayout(list: SavedPageTemplate[], id: string): PageTemplateLayoutId {
  return list.find((t) => t.id === id)?.layoutId || 'cover';
}

export default PrintTemplatesModal;

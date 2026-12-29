import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModalFocus } from '../utils/useModalFocus';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Images,
  RotateCcw,
  Trash2,
  WandSparkles,
  X
} from 'lucide-react';
import { PageFormat, PageImage, PageSlot, PaperFinish } from '../types';
import {
  BRIGHTNESS_MAX,
  BRIGHTNESS_MIN,
  CONTRAST_MAX,
  CONTRAST_MIN,
  MAX_PAGE_IMAGES,
  OFFSET_LIMIT,
  ROTATION_MAX,
  ROTATION_MIN,
  SATURATION_MAX,
  SATURATION_MIN,
  ZOOM_MAX,
  ZOOM_MIN,
  addPageImage,
  defaultPageImage,
  focusFromLuminance,
  focusOffsets,
  movePageImage,
  normalizePageImages,
  removePageImage,
  updatePageImage
} from '../print/pageImages';
import { templateImageSlots } from '../print/pageTemplates';
import { loadHtmlImage, pagePreviewDataUrl } from '../print/pageRenderer';
import { pageRatio } from '../print/printFormat';

interface PageDesignModalProps {
  isOpen: boolean;
  onClose: () => void;
  page: PageSlot | null;
  format: PageFormat;
  finish?: PaperFinish;
  onChange: (next: PageSlot) => void;
}

const chip = (active: boolean) =>
  `rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
    active
      ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
      : 'border-dark-700/70 bg-dark-850 text-dark-300 hover:border-dark-500 hover:text-dark-100'
  }`;

export const PageDesignModal: React.FC<PageDesignModalProps> = ({
  isOpen,
  onClose,
  page,
  format,
  finish,
  onChange
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useModalFocus(modalRef, isOpen, { onEscape: onClose });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [busyFocus, setBusyFocus] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const images = useMemo(() => (page ? normalizePageImages(page) : []), [page]);
  const selected = images.find((im) => im.id === selectedId) || images[0] || null;

  useEffect(() => {
    if (!isOpen) return;
    setNotice('');
    setPreview(null);
    setSelectedId((prev) => (prev && images.some((i) => i.id === prev) ? prev : images[0]?.id ?? null));
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (selectedId && images.length > 0 && !images.some((i) => i.id === selectedId)) {
      setSelectedId(images[0].id);
    }
  }, [images, selectedId]);

  // Aperçu composite (léger debounce pendant les curseurs).
  useEffect(() => {
    if (!isOpen || !page) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      pagePreviewDataUrl(page, format, finish, 420, 0.8)
        .then((url) => {
          if (!cancelled) setPreview(url);
        })
        .catch(() => {
          if (!cancelled) setPreview(null);
        });
    }, 140);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, page, format, finish]);

  if (!isOpen || !page) return null;

  const title = page.title ?? '';

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (list.length === 0) return;
    let current = page;
    let pending = list.length;
    let added = 0;
    list.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result || '');
        if (url) {
          const before = normalizePageImages(current).length;
          current = addPageImage(current, url);
          if (normalizePageImages(current).length > before) added += 1;
        }
        pending -= 1;
        if (pending === 0) {
          onChange(current);
          const now = normalizePageImages(current);
          if (now.length > 0) setSelectedId(now[Math.min(now.length - 1, added - 1 >= 0 ? added - 1 : 0)]?.id ?? now[0].id);
          setNotice(
            current !== page
              ? `${now.length} visuel${now.length > 1 ? 's' : ''} sur la page (${Math.min(
                  MAX_PAGE_IMAGES,
                  now.length
                )} maximum).`
              : 'Ajout impossible : 4 visuels maximum par page.'
          );
        }
      };
      reader.readAsDataURL(file);
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  const patchSelected = (patch: Partial<PageImage>) => {
    if (!selected) return;
    onChange(updatePageImage(page, selected.id, patch));
  };

  const handleSmartCrop = async () => {
    if (!selected || busyFocus) return;
    setBusyFocus(true);
    try {
      const img = await loadHtmlImage(selected.url);
      const cols = 24;
      const rows = 24;
      const canvas = document.createElement('canvas');
      canvas.width = cols;
      canvas.height = rows;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, cols, rows);
      const data = ctx.getImageData(0, 0, cols, rows).data;
      const lum: number[] = [];
      for (let i = 0; i < cols * rows; i += 1) {
        const o = i * 4;
        lum.push((0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2]) / 255);
      }
      const focus = focusFromLuminance(lum, cols, rows);
      const slots = page.template
        ? templateImageSlots(page.template.layoutId, images.length)
        : templateImageSlots(undefined, images.length);
      const slotIdx = Math.max(0, images.findIndex((im) => im.id === selected.id));
      const slot = slots[slotIdx] || slots[0] || { x: 0, y: 0, w: 1, h: 1 };
      const ratio = pageRatio(format);
      const slotW = 1000 * slot.w;
      const slotH = 1000 * slot.h * ratio;
      const offsets = focusOffsets(
        selected,
        slotW,
        slotH,
        img.naturalWidth || img.width,
        img.naturalHeight || img.height,
        focus
      );
      onChange(updatePageImage(page, selected.id, { fit: 'cover', ...offsets }));
      setNotice(
        `Recadrage intelligent : point focal à ${Math.round(focus.x * 100)} % / ${Math.round(
          focus.y * 100
        )} %, cadrage recentré.`
      );
    } catch {
      setNotice('Recadrage impossible : image illisible.');
    } finally {
      setBusyFocus(false);
    }
  };

  const slider = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    unit: string,
    onChangeValue: (v: number) => void
  ) => (
    <label className="block">
      <span className="flex items-center justify-between gap-2 text-[10px] font-semibold text-dark-400">
        <span>{label}</span>
        <em className="font-mono not-italic text-dark-300">
          {value > 0 && min < 0 ? '+' : ''}
          {value}
          {unit}
        </em>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChangeValue(Number(e.target.value))}
        className="w-full accent-gold-400"
      />
    </label>
  );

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
        aria-labelledby="pt-design-title"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-dark-700/80 bg-dark-900 shadow-2xl shadow-black"
      >
        <div className="flex items-center justify-between border-b border-dark-700/60 p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-gold-400/25 bg-gold-400/10 text-gold-400">
              <Images className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="pt-design-title" className="pz-title text-base font-bold text-dark-50">
                Design de la page {page.index}
              </h3>
              <p className="text-xs text-dark-400">
                Titre, 1 à 4 visuels, cadrage, rotation et retouches colorimétriques.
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

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 md:grid-cols-[minmax(0,230px)_minmax(0,1fr)] sm:p-5 custom-scrollbar">
          {/* Aperçu + titre + liste des visuels */}
          <div className="space-y-3">
            <div className="overflow-hidden rounded-xl border border-dark-700/80 bg-dark-950">
              {preview ? (
                <img src={preview} alt={`Aperçu de la page ${page.index}`} className="block h-auto w-full" />
              ) : (
                <div className="flex aspect-[1/1.41] items-center justify-center text-[11px] text-dark-500">
                  Aperçu…
                </div>
              )}
            </div>
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold text-dark-400">
                Titre de la page (sommaire automatique)
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => onChange({ ...page, title: e.target.value.slice(0, 80) })}
                placeholder={`Ex. Édito, Chapitre 1…`}
                aria-label="Titre de la page"
                className="w-full rounded-xl border border-dark-700/80 bg-dark-850 px-2.5 py-2 text-xs text-dark-100 outline-none placeholder:text-dark-500 focus:border-gold-400"
              />
            </label>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[10px] font-semibold text-dark-400">
                  Visuels ({images.length}/{MAX_PAGE_IMAGES})
                </span>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={images.length >= MAX_PAGE_IMAGES}
                  className="flex items-center gap-1 rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 py-1 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-35"
                >
                  <ImagePlus className="h-3 w-3" aria-hidden="true" />
                  Ajouter
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  className="hidden"
                  aria-label="Ajouter des images à la page"
                  onChange={(e) => handleFiles(e.target.files)}
                />
              </div>
              {images.length === 0 ? (
                <p className="rounded-xl border border-dashed border-dark-700/60 px-2.5 py-2 text-[10px] leading-relaxed text-dark-400">
                  1 image remplit la page ; 2 à 4 images sont réparties automatiquement en
                  grille.
                </p>
              ) : (
                <ul className="space-y-1">
                  {images.map((im, idx) => {
                    const active = selected?.id === im.id;
                    return (
                      <li key={im.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedId(im.id)}
                          aria-pressed={active}
                          className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg border p-1 pr-2 text-left transition-colors ${
                            active
                              ? 'border-gold-400/60 bg-gold-400/[0.08]'
                              : 'border-dark-700/70 bg-dark-850 hover:border-dark-500'
                          }`}
                        >
                          <img
                            src={im.url}
                            alt=""
                            className="h-9 w-9 flex-shrink-0 rounded object-cover"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[10px] font-semibold text-dark-100">
                              Image {idx + 1}
                            </span>
                            <span className="block font-mono text-[10px] text-dark-400">
                              {im.fit === 'cover' ? 'Remplir' : 'Ajuster'} · {Math.round(im.zoom * 100)} %
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          aria-label={`Monter l’image ${idx + 1}`}
                          onClick={() => onChange(movePageImage(page, im.id, -1))}
                          className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100 disabled:opacity-25"
                        >
                          <ArrowUp className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === images.length - 1}
                          aria-label={`Descendre l’image ${idx + 1}`}
                          onClick={() => onChange(movePageImage(page, im.id, 1))}
                          className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100 disabled:opacity-25"
                        >
                          <ArrowDown className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Retirer l’image ${idx + 1}`}
                          onClick={() => onChange(removePageImage(page, im.id))}
                          className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-dark-400 transition-colors hover:bg-red-500/10 hover:text-red-300"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Réglages du visuel sélectionné */}
          <div className="space-y-3">
            {selected ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => patchSelected({ fit: 'cover' })}
                      aria-pressed={selected.fit === 'cover'}
                      className={chip(selected.fit === 'cover')}
                    >
                      Remplir
                    </button>
                    <button
                      type="button"
                      onClick={() => patchSelected({ fit: 'contain' })}
                      aria-pressed={selected.fit === 'contain'}
                      className={chip(selected.fit === 'contain')}
                    >
                      Ajuster
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleSmartCrop}
                      disabled={busyFocus}
                      className="flex items-center gap-1 rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 py-1.5 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-50"
                    >
                      <WandSparkles className="h-3 w-3" aria-hidden="true" />
                      {busyFocus ? 'Analyse…' : 'Recadrage intelligent'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        patchSelected(defaultPageImage(selected.url, selected.id))
                      }
                      className="flex items-center gap-1 rounded-lg border border-dark-700/70 px-2 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-300"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Réinitialiser
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  {slider(
                    'Zoom de l’image',
                    Math.round(selected.zoom * 100),
                    Math.round(ZOOM_MIN * 100),
                    Math.round(ZOOM_MAX * 100),
                    5,
                    ' %',
                    (v) => patchSelected({ zoom: v / 100 })
                  )}
                  {slider(
                    'Rotation de l’image',
                    Math.round(selected.rotation),
                    ROTATION_MIN,
                    ROTATION_MAX,
                    1,
                    '°',
                    (v) => patchSelected({ rotation: v })
                  )}
                  {slider(
                    'Cadrage horizontal',
                    Math.round(selected.offsetX * 100),
                    Math.round(-OFFSET_LIMIT * 100),
                    Math.round(OFFSET_LIMIT * 100),
                    1,
                    ' %',
                    (v) => patchSelected({ offsetX: v / 100 })
                  )}
                  {slider(
                    'Cadrage vertical',
                    Math.round(selected.offsetY * 100),
                    Math.round(-OFFSET_LIMIT * 100),
                    Math.round(OFFSET_LIMIT * 100),
                    1,
                    ' %',
                    (v) => patchSelected({ offsetY: v / 100 })
                  )}
                </div>

                <div className="border-t border-dark-800 pt-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-dark-400">
                    Retouches colorimétriques
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-x-3 gap-y-1">
                    {slider(
                      'Luminosité',
                      Math.round(selected.brightness * 100),
                      Math.round(BRIGHTNESS_MIN * 100),
                      Math.round(BRIGHTNESS_MAX * 100),
                      1,
                      ' %',
                      (v) => patchSelected({ brightness: v / 100 })
                    )}
                    {slider(
                      'Contraste',
                      Math.round(selected.contrast * 100),
                      Math.round(CONTRAST_MIN * 100),
                      Math.round(CONTRAST_MAX * 100),
                      1,
                      ' %',
                      (v) => patchSelected({ contrast: v / 100 })
                    )}
                    {slider(
                      'Saturation',
                      Math.round(selected.saturation * 100),
                      Math.round(SATURATION_MIN * 100),
                      Math.round(SATURATION_MAX * 100),
                      1,
                      ' %',
                      (v) => patchSelected({ saturation: v / 100 })
                    )}
                  </div>
                </div>

                <p className="text-[10px] leading-relaxed text-dark-400">
                  Les visuels multiples sont répartis automatiquement : 1 image en pleine page,
                  2 côte à côte, 3 avec une grande à gauche, 4 en grille 2 × 2. Les réglages
                  s’appliquent à la page {page.index} dans la 3D et dans les exports.
                </p>
              </>
            ) : (
              <div className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-xl border border-dashed border-dark-700/60 p-4 text-center">
                <Images className="mb-2 h-6 w-6 text-dark-500" aria-hidden="true" />
                <p className="text-[11px] leading-relaxed text-dark-400">
                  Aucun visuel sur cette page. Ajoutez une ou plusieurs images pour les composer
                  en grille ; un modèle de page peut aussi servir de fond.
                </p>
              </div>
            )}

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

export default PageDesignModal;

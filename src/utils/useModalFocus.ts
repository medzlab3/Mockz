import { useEffect, useRef, type RefObject } from 'react';

/**
 * Accessibilité des dialogues : focus à l'ouverture, Tab confiné dans le
 * dialogue, Échap optionnel et focus rendu à l'élément d'origine à la
 * fermeture. Une pile globale garantit que seul le dialogue du dessus réagit
 * (confirmation ouverte au-dessus d'une modale, par exemple).
 *
 * Usage : `const ref = useRef<HTMLDivElement>(null); useModalFocus(ref, open, { onEscape: onClose });`
 * puis `ref` sur l'élément `role="dialog"`. Un enfant `[data-autofocus]` reçoit
 * le focus en priorité ; sinon le premier champ (pointeur fin) ou le dialogue
 * lui-même (écran tactile, pour ne pas ouvrir le clavier).
 */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

const stack: HTMLElement[] = [];

function isVisible(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const s = getComputedStyle(el);
  return s.visibility !== 'hidden' && s.display !== 'none';
}

export function getFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => isVisible(el) && !el.closest('[inert]')
  );
}

function isCoarsePointer(): boolean {
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

function focusInitial(root: HTMLElement) {
  if (root.contains(document.activeElement) && document.activeElement !== root) return;
  const auto = root.querySelector<HTMLElement>('[data-autofocus]');
  let target: HTMLElement | null = auto && isVisible(auto) ? auto : null;
  if (!target && !isCoarsePointer()) {
    const items = getFocusable(root);
    target = items.find((el) => el.matches('input, textarea, select')) ?? items[0] ?? null;
  }
  if (!target) {
    if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
    target = root;
  }
  target.focus({ preventScroll: true });
}

export interface ModalFocusOptions {
  /** Appelé sur Échap quand ce dialogue est au-dessus de la pile. */
  onEscape?: () => void;
}

export function useModalFocus(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  options: ModalFocusOptions = {}
): void {
  const escapeRef = useRef(options.onEscape);
  escapeRef.current = options.onEscape;

  useEffect(() => {
    if (!open) return;
    const root = ref.current;
    if (!root) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    stack.push(root);
    const raf = requestAnimationFrame(() => focusInitial(root));

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== root) return;
      if (e.key === 'Escape') {
        const cb = escapeRef.current;
        if (cb) {
          e.stopPropagation();
          cb();
        }
        return;
      }
      if (e.key !== 'Tab') return;
      const items = getFocusable(root);
      if (!items.length) {
        e.preventDefault();
        root.focus({ preventScroll: true });
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === root || !root.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !root.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey, true);
      const idx = stack.lastIndexOf(root);
      if (idx >= 0) stack.splice(idx, 1);
      if (previous && document.contains(previous)) {
        try {
          previous.focus({ preventScroll: true });
        } catch {
          /* élément devenu non focalisable */
        }
      }
    };
  }, [open, ref]);
}

export default useModalFocus;

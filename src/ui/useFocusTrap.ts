import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

const FOCUSABLE = 'a[href],button,input,select,textarea,summary,[tabindex]';

function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('tabindex') !== '-1' && el.getAttribute('aria-hidden') !== 'true',
  );
}

/** Make every element outside `dialog` inert (aria-hidden as a fallback), returning an undo function. */
function isolate(dialog: HTMLElement): () => void {
  const undo: Array<() => void> = [];
  let node: HTMLElement | null = dialog;
  while (node && node !== document.body) {
    const parent: HTMLElement | null = node.parentElement;
    if (!parent) break;
    for (const sib of Array.from(parent.children)) {
      if (sib === node || !(sib instanceof HTMLElement) || sib.tagName === 'SCRIPT') continue;
      const hadInert = sib.hasAttribute('inert');
      const prevHidden = sib.getAttribute('aria-hidden');
      sib.setAttribute('inert', '');
      sib.setAttribute('aria-hidden', 'true');
      undo.push(() => {
        if (!hadInert) sib.removeAttribute('inert');
        if (prevHidden === null) sib.removeAttribute('aria-hidden');
        else sib.setAttribute('aria-hidden', prevHidden);
      });
    }
    node = parent;
  }
  return () => undo.forEach((u) => u());
}

/**
 * Modal focus handling while `active`: focus moves to `initial`, Tab and Shift+Tab cycle inside `dialog`,
 * Escape calls `onEscape` from anywhere, the background is inert, and focus returns to `opener()` on close
 * (or to the page heading or main landmark if the opener is gone).
 */
export function useFocusTrap(active: boolean, dialog: RefObject<HTMLElement | null>, initial: RefObject<HTMLElement | null>, opener: () => HTMLElement | null, onEscape: () => void) {
  const esc = useRef(onEscape);
  esc.current = onEscape;
  const getOpener = useRef(opener);
  getOpener.current = opener;

  useEffect(() => {
    const root = dialog.current;
    if (!active || !root) return;
    const release = isolate(root);
    initial.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        esc.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables(root);
      if (!items.length) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const cur = document.activeElement as HTMLElement | null;
      const inside = !!cur && root.contains(cur);
      if (!inside || (e.shiftKey && cur === first) || (!e.shiftKey && cur === last) || !items.includes(cur)) {
        e.preventDefault();
        (e.shiftKey && inside ? last : first).focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('keydown', key, true);
      release();
      const o = getOpener.current();
      if (o && o.isConnected) {
        o.focus({ preventScroll: true });
        return;
      }
      const fallback = document.querySelector<HTMLElement>('main h1, main h2, h1, h2') ?? document.querySelector<HTMLElement>('main');
      if (fallback) {
        if (!fallback.hasAttribute('tabindex')) fallback.setAttribute('tabindex', '-1');
        fallback.focus({ preventScroll: true });
      }
    };
  }, [active, dialog, initial]);
}

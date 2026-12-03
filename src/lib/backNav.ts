'use client';

import { useEffect, useRef } from 'react';

/**
 * The phone's Back button (and the browser's) goes back one step inside the app instead of
 * leaving it: it closes the open camera, photo or window first, then returns to the previous screen.
 *
 * Every screen change and every open window adds one browser history entry. Back removes the
 * newest one. When a window is closed with its own button, its entry is removed too, so Back
 * never has to be pressed twice. On the very first screen, Back leaves the app as usual.
 */

type Layer = { id: number; close: () => void };

const layers: Layer[] = [];
let tabHandler: ((tab: string | undefined) => void) | null = null;
let installed = false;
let seq = 0;
// history.back() calls of our own that have not arrived yet, and work waiting for them
let skip = 0;
let waiting: (() => void)[] = [];

const install = () => {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('popstate', (e) => {
    if (skip > 0) {
      skip--;
      if (skip === 0) {
        const w = waiting;
        waiting = [];
        w.forEach((f) => f());
      }
      return;
    }
    const top = layers.pop();
    if (top) {
      top.close();
      return;
    }
    tabHandler?.((e.state as { tab?: string } | null)?.tab);
  });
};

/** Run now, or once our own pending history.back() has arrived (history.back is not immediate) */
const whenSettled = (f: () => void) => (skip > 0 ? waiting.push(f) : f());

const push = (extra: Record<string, unknown>) =>
  whenSettled(() => {
    // Keep the Next.js router's own fields; a new screen never belongs to a window
    const { layer: _layer, ...state } = (window.history.state ?? {}) as Record<string, unknown>;
    window.history.pushState({ ...state, ...extra }, '');
  });

/** The page tells which screen is showing now, and what to do when Back returns to an earlier one */
export const startTabHistory = (current: string, onBack: (tab: string | undefined) => void) => {
  install();
  tabHandler = onBack;
  window.history.replaceState({ ...(window.history.state ?? {}), tab: current }, '');
};

export const stopTabHistory = () => {
  tabHandler = null;
};

/** A new screen was opened */
export const pushTab = (tab: string) => {
  install();
  push({ tab });
};

/** While `open` is true, Back calls `close` instead of leaving the screen */
export const useBackClose = (open: boolean, close: () => void) => {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    install();
    const id = ++seq;
    layers.push({ id, close: () => closeRef.current() });
    push({ layer: id });
    return () => {
      const i = layers.findIndex((l) => l.id === id);
      if (i < 0) return; // Back already removed it
      layers.splice(i, 1);
      // Closed with its own button: take its history entry away too, unless a new screen was
      // opened on top of it (then it stays, and Back simply passes over it)
      if ((window.history.state as { layer?: number } | null)?.layer !== id) return;
      skip++;
      window.history.back();
    };
  }, [open]);
};

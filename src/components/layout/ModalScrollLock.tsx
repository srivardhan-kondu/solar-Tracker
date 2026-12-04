'use client';

import { useEffect } from 'react';

/**
 * While any pop-up is open (a full-screen overlay: `fixed inset-0`), the page behind it must not scroll.
 * Without this, swiping inside a pop-up's list (e.g. "Change villages") also scrolled the screen behind it.
 * One watcher for every pop-up, so new ones are covered too.
 */
export const ModalScrollLock = () => {
  useEffect(() => {
    const root = document.documentElement;
    let locked = false;
    let frame = 0;

    const check = () => {
      frame = 0;
      const open = Array.from(document.querySelectorAll<HTMLElement>('.fixed.inset-0')).some((el) => el.getClientRects().length > 0);
      if (open === locked) return;
      locked = open;
      // overflow on <html> and <body> stops the page scrolling; overscroll stops a list "handing on" its scroll
      root.style.overflow = open ? 'hidden' : '';
      document.body.style.overflow = open ? 'hidden' : '';
      root.style.overscrollBehavior = open ? 'none' : '';
    };

    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(check);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    check();
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      root.style.overflow = '';
      document.body.style.overflow = '';
      root.style.overscrollBehavior = '';
    };
  }, []);
  return null;
};

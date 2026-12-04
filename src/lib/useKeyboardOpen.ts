'use client';

import { useEffect, useState } from 'react';

/** Typing boxes that bring up the phone's keyboard (not checkboxes, buttons, selects…) */
const isTypingBox = (el: EventTarget | null) => {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (!(el instanceof HTMLInputElement) || el.readOnly || el.disabled) return false;
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'hidden', 'image'].includes(el.type);
};

/**
 * True while someone is typing (the phone's keyboard is up). The bottom menu bar is hidden then:
 * the keyboard shrinks the screen, and the bar would otherwise sit over the box being typed in.
 */
export const useKeyboardOpen = () => {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    // The screen's full height, without the keyboard (it grows if the phone is turned)
    let fullHeight = vv?.height ?? window.innerHeight;
    // The keyboard takes at least a fifth of the screen; when the height is back, it has gone down
    const keyboardShown = () => !vv || vv.height < fullHeight * 0.8;
    const update = () => setOpen(isTypingBox(document.activeElement) && keyboardShown());

    const onIn = (e: FocusEvent) => {
      // Assume the keyboard comes up; the resize below corrects it if it does not
      if (isTypingBox(e.target)) setOpen(true);
    };
    // Moving straight to the next box sends focusout then focusin: wait a moment before showing the bar again
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onOut = () => {
      clearTimeout(timer);
      timer = setTimeout(update, 100);
    };
    // Android's Back button closes the keyboard but leaves the box selected: the height tells
    const onResize = () => {
      if (!vv) return;
      // No box selected: the keyboard is down, so this is the full height (also after turning the phone)
      fullHeight = isTypingBox(document.activeElement) ? Math.max(fullHeight, vv.height) : vv.height;
      update();
    };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    vv?.addEventListener('resize', onResize);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
      vv?.removeEventListener('resize', onResize);
    };
  }, []);
  return open;
};

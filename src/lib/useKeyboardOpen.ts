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
    const onIn = (e: FocusEvent) => setOpen(isTypingBox(e.target));
    // Moving straight to the next box sends focusout then focusin: wait a moment before showing the bar again
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onOut = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setOpen(isTypingBox(document.activeElement)), 100);
    };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
    };
  }, []);
  return open;
};

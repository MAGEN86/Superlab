import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Pop-up dialogs are drawn straight into <body>: inside the header (backdrop-blur) a "fixed" box is placed
 * against the header, not the screen – the parent gate opened from the credit balance was cut off on phones.
 */
export function toBody(dialog: ReactNode) {
  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body);
}

/** Marks a dialog's full-screen backdrop, so header pop-overs don't close when the dialog is tapped. */
export const DIALOG_ATTR = { 'data-dialog': '' } as const;

/** A tap inside an open dialog (drawn in <body>, outside the pop-over that opened it). */
export function inDialog(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-dialog]') !== null;
}

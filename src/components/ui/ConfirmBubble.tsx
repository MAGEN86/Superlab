import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button3D, type ButtonVariant } from './Button3D';

interface ConfirmBubbleProps {
  /** Show the bubble (the parent opens it from its own button). */
  open: boolean;
  question: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  confirmVariant?: ButtonVariant;
  onConfirm: () => void;
  onCancel: () => void;
  /** The buttons the bubble points at – it opens just above them, as wide as this wrapper. */
  children: ReactNode;
  className?: string;
  /** Where the tail points: the middle of the wrapper, or its end (the last button – e.g. the gallery's 🗑️). */
  tail?: 'center' | 'end';
}

/**
 * A small speech bubble "are you sure?" right above the button that was tapped (lighter than a full-screen dialog).
 * Escape, a tap anywhere outside or "cancel" closes it.
 */
export function ConfirmBubble({ open, question, confirmLabel, cancelLabel, confirmVariant = 'orange', onConfirm, onCancel, children, className = '', tail = 'center' }: ConfirmBubbleProps) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onCancel();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, onCancel]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      {children}
      <AnimatePresence>
        {open && (
          <motion.div
            role="alertdialog"
            aria-labelledby={id}
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 400, damping: 26 }}
            className="@container absolute inset-x-0 bottom-full z-30 mb-3 flex flex-col gap-2 rounded-2xl border-4 border-lab-ink bg-white p-3 text-center shadow-soft"
          >
            <p id={id} className="font-bold leading-snug">
              {question}
            </p>
            {/* Side by side when there is room, one above the other in a narrow card (two heroes per row on phones). */}
            <div className="flex flex-col gap-2 @[15rem]:flex-row">
              <Button3D variant={confirmVariant} onClick={onConfirm} className="min-w-0 flex-1 px-3" autoFocus>
                {confirmLabel}
              </Button3D>
              <Button3D variant="white" onClick={onCancel} className="min-w-0 flex-1 px-3">
                {cancelLabel}
              </Button3D>
            </div>
            {/* The bubble's tail, pointing down at the buttons (a rotated square – physical sides on purpose). */}
            <span
              aria-hidden
              className={`absolute -bottom-[0.6rem] size-4 rotate-45 border-r-4 border-b-4 border-lab-ink bg-white ${tail === 'end' ? 'end-7' : 'left-1/2 -translate-x-1/2'}`}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

import { AnimatePresence } from 'framer-motion';
import { useCallback, useState, type ReactNode } from 'react';
import { ParentGateDialog } from '../components/ui/ParentGate';
import { isGateOpen } from '../services/parentGate';

/**
 * `ask(action)` runs the action right away when the gate is open (a grown-up answered in the last few minutes),
 * otherwise shows the question first. Render `gate` somewhere in the component.
 */
export function useParentGate(): { ask: (action: () => void) => void; gate: ReactNode } {
  const [pending, setPending] = useState<(() => void) | null>(null);
  const ask = useCallback((action: () => void) => {
    if (isGateOpen()) action();
    else setPending(() => action);
  }, []);
  const gate = (
    <AnimatePresence>
      {pending && (
        <ParentGateDialog
          onPass={() => {
            const action = pending;
            setPending(null);
            action();
          }}
          onCancel={() => setPending(null)}
        />
      )}
    </AnimatePresence>
  );
  return { ask, gate };
}

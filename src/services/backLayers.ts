/**
 * Inner "layers" for the phone's back button: a part of a screen that opens over it (the hall's hero picker, a duel, a
 * hero shown big…) goes into the browser history like a screen does, so "back" closes it first instead of leaving the
 * whole screen. App.tsx keeps one back stack of screens AND layers (setLayerOpener); components use hooks/useBackLayer.
 *
 * A layer is closed one of three ways:
 * - the back button → App pops it and calls its `close` (the component closes it);
 * - the component's own button → `closeFromUi` takes its history entry away (history.back – App then just drops it);
 * - the screen goes away with the layer open (e.g. "create a new hero" from the picker) → `dispose`: the entry stays,
 *   "dead", and App skips it when "back" reaches it (one press = one visible step).
 */

export interface BackLayer {
  close: () => void;
  state: 'open' | 'closing' | 'dead';
}

let opener: ((layer: BackLayer) => void) | null = null;

/** App.tsx: puts a new layer on its back stack + the browser history. Returns unregister. */
export function setLayerOpener(fn: (layer: BackLayer) => void): () => void {
  opener = fn;
  return () => {
    if (opener === fn) opener = null;
  };
}

export interface BackLayerHandle {
  /** The component closed the layer itself – take its history entry away. */
  closeFromUi(): void;
  /** The screen went away with the layer still open. */
  dispose(): void;
}

const NOOP: BackLayerHandle = { closeFromUi() {}, dispose() {} };

/** Opens a layer; `close` is called when the back button closes it. Outside App (tests) nothing happens. */
export function openBackLayer(close: () => void): BackLayerHandle {
  if (!opener) return NOOP;
  const layer: BackLayer = { close, state: 'open' };
  opener(layer);
  return {
    closeFromUi() {
      if (layer.state !== 'open') return;
      layer.state = 'closing';
      window.history.back();
    },
    dispose() {
      if (layer.state === 'open') layer.state = 'dead';
    },
  };
}

/**
 * App.tsx: "back" popped this layer. 'done' = handled (the screen stays); 'skip' = a dead layer – go back once more.
 */
export function popLayer(layer: BackLayer): 'done' | 'skip' {
  if (layer.state === 'open') {
    layer.state = 'dead';
    layer.close();
    return 'done';
  }
  if (layer.state === 'closing') {
    layer.state = 'dead';
    return 'done';
  }
  return 'skip';
}

/**
 * The coloring-page sentence (black & white line art) that ends every coloring-page prompt (buildColoringPrompt).
 * Its own file with no imports: the server (api/lab.ts COLORING_ANCHOR) spots free coloring pages by it, and a server
 * test keeps both equal.
 */
export const COLORING_PAGE_ANCHOR =
  'clean black outlines of medium even thickness, closed shapes, pure white fills, no shading, no gray, no hatching, no gradients, no solid black areas, no text, no frame, white background, kid-friendly';

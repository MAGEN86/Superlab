---
name: coloring-page
description: Turn a hero picture (or any colored kids' illustration) into a faithful black-and-white coloring page – same composition, pose, background and details, as clean closed outlines a child can color. Use whenever working on coloring pages, src/services/activityPages.ts, lineArt.ts, buildColoringPrompt, or ColoringBoard.
---

# Coloring Page From a Picture ("דף צביעה")

## 1. The goal (decided with the user, with a reference pair)
The coloring page is **the same picture, traced** – not a new drawing.

| Source (colored hero image) | Wanted coloring page |
|---|---|
| Clay-style octopus-giraffe centaur, sword up, glowing swirl rings, cobblestone path, snowy mountains, round trees, clouds, flowers | Identical composition and pose, every element kept (sword, swirls, path stones, mountains, trees, flowers), drawn as clean black outlines on white |

Rules that follow from the reference:
* **Keep everything**: same framing, pose, expression, background, props, and effects (the glowing swirls become outlined ribbons).
* **Patterns become outlined shapes**: spots → closed outlines, cobblestones → small outlined stones, suction cups → small circles. Kids color *inside* them, so they must be closed.
* **No tone at all**: no shading, gray, hatching, gradients, solid black fills (except tiny pupils), no texture noise.
* **Clean line weight**: medium, even outlines (thicker on the outer silhouette is fine). Not sketchy, not marker-thick.
* **No text, no frame, no watermark** inside the drawing (the app draws its own frame and Hebrew labels).
* Light-action safety still applies (CLAUDE.md): the glowing sword stays a friendly toy sword.

The **wrong** results we had before, never go back to them:
* ❌ Re-imagining the hero as a cute chibi in an invented scene (lost the child's actual picture).
* ❌ Edge-detecting the colored image in the browser (noisy double lines, broken shapes, blurry when upscaled).
* ❌ Filling "small pockets" with ink, which destroys stones, spots and other small details the child wants to color.

## 2. How to generate it (image-to-image)
Send the hero picture itself as the **reference image** and ask for a conversion. Use the picture's aspect ratio (hero images are 1:1).

Prompt template (`buildColoringPrompt(bible)` – English only, ends with `COLORING_PAGE_ANCHOR`):
```
Convert this exact image into a black and white coloring book page.
Keep the exact same composition, framing, pose, character design, background and every object
(<visualSummary short>; <costumeAndGear>) – trace it faithfully, do not redraw, simplify or move anything.
Turn colors, glows and textures into clean closed outline shapes (spots, stones, patterns become outlined areas to color).
<COLORING_PAGE_ANCHOR>
```
`COLORING_PAGE_ANCHOR` = clean black outlines of medium even thickness, closed shapes, pure white fills, no shading, no gray, no hatching, no solid black areas, no text, no frame, white background, kid-friendly.

Negative additions: `color, shading, gray tones, gradients, hatching, sketchy lines, solid black fills, text, frame, border`.

The reference image must be a **raster** data URL (`isRasterDataUrl`). SVG mock art can't be sent – then use the browser fallback (section 4).

## 3. Post-processing of the AI result (`lineArtFromImage(img, { isLineArt: true })`)
Keep it gentle – the AI already drew clean lines:
1. `darkPixels` (luminance < 150) → ink mask.
2. `removeSmall` – only tiny dust (≈ 6 px at 512 scale). Never larger, or small details vanish.
3. Thicken by at most 1 px at 1024 – only so thin lines survive printing.
4. **No** `fillSmallPockets` for AI line art.
Process at 1024 px; never upscale a small result more than ~1.6× (blurry lines).

## 4. Fallback without AI (demo mode / SVG mock art / AI error)
Trace the transparent hero "sticker" (`renderHeroCutout`) with `edgeMagnitude` → threshold → `removeSmall` → `fillSmallPockets`, and draw the simple scene doodles (clouds, stars, sun, flowers, hills) around it on canvas. This is a placeholder, not the target quality.

## 5. Page layout (app)
* The drawing keeps its aspect ratio; the printable A4 page follows it (square/portrait art → portrait page, wide art → landscape).
* Rounded frame, "דף צביעה" labels with outline stars around it (user's earlier reference), hero name at the bottom.
* On-screen coloring uses the same line art; walls for the bucket fill come from the original lines (`fill.ts`).

## 6. Quality checklist before shipping a change
- [ ] Same composition as the source picture (overlay them at 50% – shapes line up).
- [ ] Every region is closed (bucket fill of the body does not leak into the background).
- [ ] No gray / shading / black blobs; no text or frame inside the art.
- [ ] Small details (spots, stones, flowers) still there and colorable.
- [ ] Lines print clearly on A4 (≈ 3–5 px at 150 dpi).
- [ ] Prompt is English only (`sanitizePrompt`), safety words softened.

## 7. Measured on the reference result (1024 px)
Gentle pipeline (`darkPixels` < 150, `removeSmall` 24 px, thicken 1 px): 46 ms, ink coverage 19 %.
Bucket fill stays inside its area: sky ≈ 265k px, octopus head ≈ 61k px, a ground patch ≈ 5k px – no leaks,
stones / spots / suction cups all kept. Threshold 190 gave the same result → keep 150.

## 8. Testing
* Free: tune post-processing on a saved AI result (e.g. the reference coloring page) in the browser – load it, run `lineArtFromImage(..., { isLineArt: true })`, compare.
* Paid (a few cents per image): one live generation with a raster hero – **ask the user first**.

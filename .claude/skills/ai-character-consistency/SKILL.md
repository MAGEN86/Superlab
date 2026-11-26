---
name: ai-character-consistency
description: Engineer prompts, build structured Character Bibles, enforce kid-safe content filtering, and maintain visual consistency across hero images, story pages, and short videos. Use whenever working on src/services/aiService.ts, prompt builders, or Mock Mode.
---

# AI Prompt Engineering & Character Consistency

## 1. Two-Step Generation Pipeline (Hebrew Input -> English Prompt)
* User inputs arrive in Hebrew (animals, name, powers, outfit, colors, personality).
* **Never** send raw Hebrew directly to image/video generation models.
* Always build a structured English **Character Bible** (`characterBible`) first and persist it on the `Hero` object.

## 2. Character Bible Schema
Every generated hero must store a reusable `characterBible` containing:
* `visualSummary`: 2–3 concise English sentences describing the exact animal fusion anatomy (e.g., "A heroic cartoon hybrid with the feathered head and wings of a green parrot and the athletic body of a golden deer").
* `costumeAndGear`: Exact outfit, colors, emblem, and accessories (e.g., "wearing glowing red pilot goggles, a blue cape with a lightning bolt emblem, and holding a swirling fire-and-water sword").
* `artStyle`: Fixed style anchor to prevent drift across scenes.

## 3. Fixed Art Style Anchor
Append this exact style directive to every image and video prompt unless explicitly overridden:
> `"3D Pixar-style animated movie character, vibrant saturated colors, expressive friendly face, heroic dynamic pose, soft studio lighting, kid-friendly, high detail, clean uncluttered composition"`

## 4. Consistency Across Story Pages & Videos
* For every `StoryPage` image and `VideoStudio` prompt:
  1. Inject the hero's exact `visualSummary` and `costumeAndGear` verbatim.
  2. Add only the new scene action, setting, and mood (e.g., `"flying over a colorful futuristic city at sunset"`).
  3. Pass the hero's base image as a reference image whenever the active API supports image-to-image / image-to-video.

## 5. Kid-Safety Guardrails
* Automatically sanitize or soften any scary, violent, or inappropriate user input into a playful, cartoonish, slapstick version (e.g., "blood/weapons/destroy" -> "glowing magic sparkles, silly foam gadgets, harmless cartoon action").
* Keep all generated Hebrew hero bios and story pages warm, upbeat, humorous, and age-appropriate (ages 4–9).

## 6. Zero-Failure Mock Mode
* If API keys are missing in `.env.local` (or Mock Mode is toggled on), `aiService.ts` must seamlessly return:
  * A realistic `characterBible` generated deterministically from the inputs.
  * Colorful, valid inline SVG/data-URL hero and scene illustrations (never broken image links).
  * Fun, natural Hebrew hero descriptions and 3–5 page stories referencing the exact animals and hero name the child chose.

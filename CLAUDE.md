# CLAUDE.md – מעבדת גיבורי-העל (Animal Fusion Superhero Studio)

A fully Hebrew (RTL) kids' web app: fuse two animals into a superhero → get an image + hero card →
turn the hero into an illustrated story or a short video.

## Tech stack
- React 19 + TypeScript 6 (strict) + Vite 8
- Tailwind CSS v4 (via `@tailwindcss/vite`, theme tokens in `src/index.css` `@theme`, no tailwind.config)
- `lucide-react` icons, `framer-motion` animations
- Vitest + jsdom + Testing Library (`npm run test`), ESLint 10 flat config (`npm run lint`)
- Persistence: `localStorage` only, always through `src/services/storage.ts`
- AI: `src/services/aiService.ts` – Gemini (text / Imagen / Veo) or OpenAI, with a full **Mock Mode**

> TypeScript is pinned to `~6.0` because `typescript-eslint` does not support TS 7 yet. Don't bump it
> until typescript-eslint's peer range allows it.

## Commands
| Purpose | Command |
|---|---|
| Dev server | `npm run dev` |
| Type check | `npx tsc --noEmit` (or `npm run typecheck`) |
| Lint | `npm run lint` |
| Unit tests | `npm run test` (watch: `npm run test:watch`) |
| Production build | `npm run build` |

### Automatic gate – run before reporting ANY milestone as done
`npx tsc --noEmit` → `npm run lint` → `npm run test` → `npm run build`. All must pass clean (no errors,
no warnings). Fix and rerun until green.

### Manual gate
Stop after **Milestone 1** and **Milestone 3**: give a short summary + 3–5 item browser checklist
(desktop + tablet/mobile) and wait for the user to reply "אפשר להמשיך" before continuing.

## Folder structure
```
src/
  types/hero.ts          Core types: Hero, HeroDraft, CharacterBible, Story, StoryPage, VideoClip…
  services/
    storage.ts           localStorage helper (heroes, stories, settings) – the ONLY place touching localStorage
    aiService.ts         Public AI API; picks Live (Gemini/OpenAI) or Mock; step-by-step fallback to Mock
    promptBuilder.ts     Hebrew choices → English CharacterBible; hero / scene / video prompt builders
    heroEnhancer.ts      Live "Prompt Enhancer": one text call → translations + Hebrew bio + stats (validated)
    storyService.ts      Illustrated story: text plan + per-page 16:9 scenes (hero image as reference), per-page fallback
    videoService.ts      Image-to-Video (Veo) or `isFallback` → client-side FallbackMovie + Hebrew captions
    safety.ts            Kid-safety softening (Hebrew + English) and sanitizePrompt (no Hebrew to models)
    translate.ts         Offline Hebrew→English dictionary for free-text items in Mock Mode
    imageUtils.ts        Compresses AI images to small JPEG so heroes fit in localStorage
    random.ts            Seeded RNG / ids (mock output is deterministic per draft + variant)
    providers/           Transport only: gemini.ts, openai.ts, types.ts (LiveProvider, fetchJson, AiError)
    mock/                Mock engine: SVG hero images, funny Hebrew texts, sample stories
  data/                  Static option lists (animals, powers, outfit, arenas…) with Hebrew + emoji
  hooks/                 useHeroes (storage-backed state), useSpeech (he-IL TTS)
  components/
    ui/                  Shared kid-UI primitives (Button3D, Chip, StarRating, Loader…)
    Creator/             Hero creation screen (choices right, preview left)
    HeroCard/            Hero card with image, stats and actions
    Gallery/             Saved heroes grid
    StoryStudio/         Illustrated story builder + StoryBook viewer (RTL page turns, swipe, "הקרא לי")
    VideoStudio/         Short video builder + FallbackMovie (16:9, 10s, Ken Burns, captions)
    AdventureHub.tsx     Stage-2 menu (story / video) + the hero's saved stories
    ParentSettings.tsx   Parent panel: demo-mode switch, active provider
  test/setup.ts          Vitest setup (jest-dom, cleanup, localStorage reset)
```
Tests live next to the code they test as `*.test.ts(x)`.

## Architecture rules
- Components never call `fetch` or `localStorage` directly – go through `services/`.
- `aiService` must work end-to-end with **no API keys**: Mock Mode is auto-enabled when keys are missing
  or when the parent-settings "מצב הדגמה" toggle is on.
- Every hero stores a `characterBible` (English). All image/video prompts are built from it so the
  character stays consistent across scenes.
- Every image/video prompt ends with the hero's style anchor (`STYLE_ANCHORS` in `promptBuilder.ts`): `comic` (default),
  `pixar` (the exact sentence from the ai-character-consistency skill) or `epic`. Tests lock the pixar sentence.
- Safety: violent / scary input is softened to a comic, friendly version before it reaches any model.
- API keys come only from `.env.local` (`VITE_*`, see `.env.example`); never commit keys.

## Visual direction (from `Sample/` reference images & videos – decided with the user)
- **Fusion body layout = the child's choice** (`fusionLayout` on the hero): `top-bottom` (animal 1 gives
  head/arms/wings/upper torso, animal 2 gives a four-legged centaur-like lower body – the look of all samples),
  `bottom-top` (swapped), or `free` (AI decides). The chosen layout is written explicitly into the
  CharacterBible `visualSummary` so the body plan never drifts between scenes/videos.
- **Art style = the child's choice** (`artStyle` on the hero), default **comic**:
  - `comic` – bold-outline colorful comic/cartoon, saturated rainbow colors, neon city glow, sparks (like "KIKI").
  - `pixar` – the skill's fixed 3D Pixar anchor sentence.
  - `epic` – cinematic semi-realistic hero art, but kept bright & friendly (never dark/grim).
  The chosen style's anchor is appended to every image/video prompt (this is the skill's "explicit override").
- **Safety level = light action**: glowing swords/clubs/gear, magic fire-and-water, cartoon sparks and
  colorful "BOOM" bursts are fine. No blood, no gore, no heavy destruction / burning ruined cities, no
  dark/menacing mood. Villains are goofy (clumsy robots, silly giant bugs, grumpy bears) and get
  defeated harmlessly (fall over, run away, turn friendly).
- Hero identity on the image: chest emblem or belt buckle with the hero's initial (like "K"). The hero's
  **name is rendered by the UI in Hebrew** over the card, never baked into the image (models can't spell Hebrew).
- Videos: 16:9, ~10 seconds, action → close-up "hero shot" ending. The client-side fallback should mimic
  that: Ken Burns pan/zoom on the hero, sparks/energy bursts, a goofy villain silhouette, final zoom-in.

## UI / design rules
- Hebrew everywhere. `<html lang="he" dir="rtl">`. Use logical Tailwind utilities
  (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`) – never `ml/mr/pl/pr/left/right`
  unless intentionally physical. Directional icons (arrows/chevrons) must be mirrored for RTL.
- Fonts: `Rubik` (body, `font-sans`) and `Varela Round` (headings, `font-display`), loaded in `index.html`.
- Kid-friendly comic look: big buttons with the 3D press effect (`.btn-3d`), rounded corners,
  soft shadows (`.card-comic`, `shadow-soft`), bright `lab-*` palette colors.
- Every label/button gets an emoji or icon next to the text (accessible for pre-readers).
- Minimum touch target ~48px. Fully responsive: desktop + iPad portrait & landscape + phone.
  Creator split view: choices on the right (first in RTL flow), preview on the left; stacked on small screens.
- Icon-only buttons need `aria-label` in Hebrew. Decorative icons get `aria-hidden`.

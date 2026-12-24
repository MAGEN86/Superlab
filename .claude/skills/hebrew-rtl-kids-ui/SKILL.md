---
name: hebrew-rtl-kids-ui
description: Design and build colorful, accessible Hebrew RTL (right-to-left) React + Tailwind UI components tailored for young children. Use whenever creating or editing UI components, layouts, buttons, forms, or animations in this app.
---

# Hebrew RTL & Kid-Friendly UI Guidelines

## 1. Strict RTL & Tailwind Logical Properties
* Assume `<html lang="he" dir="rtl">` is active globally.
* **NEVER** use physical directional classes (`ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`, `text-left`, `text-right`, `rounded-l-*`, `rounded-r-*`).
* **ALWAYS** use logical properties: `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`, `rounded-s-*`, `rounded-e-*`.
* **Directional icons:** Flip arrows/chevrons for RTL (`rtl:rotate-180` or choose the visually correct direction for "next" = left, "back" = right in Hebrew).
* **Typography:** Use rounded, friendly Hebrew-compatible fonts (`Rubik`, `Varela Round`, `Fredoka`). Keep body text at least `text-base` (16px) and headings bold and playful.

## 2. Kid-Friendly Ergonomics & Accessibility
* **Touch targets:** Every clickable button, chip, or card must have a minimum hit area of `min-h-[48px]` (ideally `52px–60px` for primary actions) with generous spacing (`gap-3` or `gap-4`) so young kids on tablets/iPads don't misclick.
* **Pre-reader friendly:** Pair every label, animal, power, and action button with a large, clear emoji or Lucide icon (`text-2xl` / `w-6 h-6`).
* **Tactile comic-book feel:**
  * Use rounded corners (`rounded-2xl` or `rounded-3xl`).
  * Give primary buttons a 3D pressable look (e.g., thick bottom border `border-b-4` that flattens on `active:border-b-0 active:translate-y-1`).
  * Use bright, high-contrast, cheerful palettes (sky blue, sunny yellow, coral, emerald, purple) on clean, uncluttered backgrounds.
* **Delightful feedback:** Use Framer Motion for gentle spring transitions (`type: "spring", stiffness: 300, damping: 20`), playful hover/tap scales (`whileTap={{ scale: 0.95 }}`), and fun Hebrew loading states instead of generic spinners.

## 3. Responsive Layout (Desktop + iPad/Tablet)
* The creator is a step-by-step wizard on every screen size: one question per screen, with big "הבא" / "הקודם" buttons.
* **No live hero preview** while choosing (the owner's decision – emoji sketches looked bad). The hero is shown only when it is ready.
* Avoid tiny dropdowns (`<select>`); prefer large visual chip grids or horizontal scrollable carousels with clear visual selection states (ring + scale + checkmark).

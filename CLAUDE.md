# CLAUDE.md – מעבדת גיבורי-העל (Animal Fusion Superhero Studio)

A fully Hebrew (RTL) kids' web app: fuse two animals into a superhero → get an image + hero card →
turn the hero into an illustrated story or a short video.

## Tech stack
- React 19 + TypeScript 6 (strict) + Vite 8
- Tailwind CSS v4 (via `@tailwindcss/vite`, theme tokens in `src/index.css` `@theme`, no tailwind.config)
- `lucide-react` icons, `framer-motion` animations
- Vitest + jsdom + Testing Library (`npm run test`), ESLint 10 flat config (`npm run lint`)
- Persistence: IndexedDB for heroes / stories / coloring (no 5 MB ceiling; `localDb.ts`) + `localStorage` for
  settings – always through `src/services/storage.ts` (sync API over a memory copy; `hydrateStorage()` before the lab opens)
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
| E2E tests | `npm run e2e` (Playwright, installed Chrome, demo-mode production build in `dist-e2e` on port 5175; desktop + phone) |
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
  config/features.ts     Feature switches (video frozen)
  i18n/                  App languages: he.ts (source of truth for keys) + en.ts (same keys, type-checked), index.ts
                         (t / setLang / initLang: <html lang/dir> + title follow the language). FIRST START: no saved
                         choice → the device region decides on every start (langFromDevice: a Hebrew language, region IL or
                         an Israeli time zone → Hebrew, anywhere else → English); once the user picks a language (setLang)
                         it is saved in settings and always wins. English is open to everyone (FEATURES.english).
                         Components use hooks/useLang (useT, useLang); ui/LanguageButton = the 🌐 switch: inside the account
                         menu next to "🔒 מדיניות פרטיות" (look="menu"; the menu shows without accounts too – a guest, no sign-out) and on
                         the sign-in screen's top row. NO FOOTER anywhere (the owner's decision); never in the header row. A tap goes through i18n/switchLang → ui/LangCurtain (mounted in main.tsx): a
                         short night curtain with 🌐 + the new language's name fades in, the language / direction flip under it,
                         it fades out – the screen never mirrors in view (reduced motion → instant switch).
                         English layout: English words are longer – keep tiles even by short labels (i18n/en.ts, options.ts
                         English names: "Bronto", "Super strong", "Legendary"…) and English-only phone sizes (`max-sm:ltr:` in
                         ui/Chip, text-xs animal names in AnimalGrid); book page text shrinks to fit its box (BookPages FitText).
                         Translated: every kid-facing screen's UI text (creator, card, gallery, activities, story form,
                         book controls, sign-in, credits) + service messages (t() outside React).
                         i18n/options.ts = option names in the app language (animalName, optionName, heroItemName,
                         personalityText, villainName…): saved heroes keep their Hebrew values, only the DISPLAY changes;
                         data `labelEn`/`nameEn` are AI prompt words, the short English UI names live there (a test checks
                         every built-in item has one; the owner's additions fall back to their prompt words).
                         AI content follows the language it was MADE in: `Hero.lang` / `Story.lang` (missing = Hebrew) – the bio,
                         demo texts (mock/heroTexts *_EN, mock/storyTextsEn.ts), the enhancer / story instructions (…_EN), the
                         book's pages, labels, reading direction (StoryBook: English books open left-to-right, page turns mirrored)
                         and read-aloud voice (speechLanguage: Hebrew letters → he-IL, else en-US; device voice of the book's
                         language). Hebrew output must stay exactly as before (tests lock it; englishContent.test.ts covers English).
                         Printables follow the APP language (coloring frame "Color me!", maze page, share messages, file names);
                         the book PDF follows the BOOK's language (texts, alignment, PDF /Lang + reading direction).
                         public/privacy-en.html = the English privacy policy (privacy.html ↔ privacy-en.html link each other;
                         keep both in step; in-app links use `account.privacyHref`). android/store-listing-en.md = Play listing text.
                         Admin page stays Hebrew RTL (dir="rtl").
  types/hero.ts          Core types: Hero, HeroDraft, CharacterBible, Story, StoryPage, VideoClip…
  services/
    storage.ts           Storage helper (+ read-aloud recordings: speechKey / loadSpeech / saveSpeech) (heroes, stories, settings, saved coloring pages) – the ONLY place touching
                         localStorage / IndexedDB. Data in IndexedDB via localDb.ts (old localStorage data moved over once),
                         loaded into memory by hydrateStorage(); localStorage fallback without IndexedDB (tests). Per-user scope + sync hooks; createBackup / restoreBackup kept (no UI now)
    appConfig.ts         The owner's settings + content (admin page): loaded at start-up from /api/lab?action=config,
                         applied to the option lists (data/catalog.ts); adminApi = the admin page's server calls
    auth.ts              Supabase Google sign-in, access state (off / signed-out / pending / approved), session token
    cloud.ts             Pull the user's data on sign-in, push every change (RLS-protected tables). FAST OPEN: the lab opens with
                         this device's copy + the last config (settings `configCache`) + the last approval (settings
                         `approvedUser`, re-checked in the background); the cloud copy arrives in the background
                         (storage startCloudPull: changes saved meanwhile are kept, and so is everything the cloud has not
                         CONFIRMED – storage `unsynced`, sent again on open / back on screen / online / after 30 s and up (cloud.ts
                         sendUnsynced); before Dec 23 2026 a failed upload was wiped by the next pull; subscribeLocalData → the screen re-reads).
                         Only a device that never had the account (or the config) waits for them.
                         BACK ON THE SCREEN (a phone app resumes without restarting): watchCloud → refreshFromCloud – a
                         light look (ids + updated_at, no pictures, at most every 20 s); the whole copy only when it changed.
    aiService.ts         Public AI API; picks Live (Gemini/OpenAI) or Mock. Picture model = `gemini-nano-banana-3` (Dec 2026,
                         the owner's decision: ~⅓ cheaper, better scenes; slower, and it may not keep the 3D pixar look). Live TEXT falls back to Mock texts, but a failed
                         live PICTURE (hero or story page) throws PictureFailedError → a Hebrew error (pictureFailMessage),
                         NEVER a demo emoji drawing; the server refunds its credits. Story pages retry busy / 429 twice first
    promptBuilder.ts     Hebrew choices → English CharacterBible; hero / scene / video prompt builders
    heroScene.ts         Variety for the hero picture (the MOMENT – the CharacterBible is untouched): pose (about half from
                         powers / personality, half an action that fits the body plan), expression, camera angle, framing
                         (close / middle / wide), time of day, sometimes one small extra, setting (from the animals); seeded per
                         draft + variant. The moment LEADS the prompt ("An action moment, not a standing pose…"); it is saved on
                         the hero (`Hero.scene`) and the user's last 6 heroes' poses / cameras are not repeated
    bodyPlan.ts          Body plan by the BODY animal (ANIMAL_BODY, a test checks every built-in animal): four legs → centaur,
                         stands up (bear, monkey, kangaroo, birds, insects; unknown animals too) → upright hero on two legs,
                         shark / dolphin / whale / seal → merperson tail, octopus / squid / jellyfish → tentacles, snail → shell,
                         crab → crab legs. Every plan ends with "Limb count: exactly two arms, …" (four / two / six legs, two
                         wings – Dec 2026: heroes sometimes came out with one arm or three legs; NEGATIVE_PROMPT also says
                         missing limbs). New owner-added animals: add them here
    heroEnhancer.ts      Live "Prompt Enhancer": one text call → translations + Hebrew bio + stats (validated)
    storyService.ts      Illustrated story: text plan + per-page SQUARE scenes (fill a book page; hero image as reference)
                         THE WRITER'S PROMPT (rewritten Dec 23 2026, checked on real books): story craft (a want, a problem by page 2, a funny
                         failed try, the power solves it, an ending that comes back to the start), read-aloud language, and for the pictures:
                         EVERY BOOK IS RICH (the owner's decision): 3-4 sentences / 35-55 words a page, rich words, plenty of plot and humor –
                         the same for every child, never by age. `cast` (≤ 3 side characters with a FIXED English look, laid into every page they are on), a `setting` per page
                         and an `action` that never names the hero ("Barak and his snail friend" drew a second hero). Parsed by parseStoryPlan.
                         THE PAGE PROMPT (promptBuilder buildScenePrompt / buildDuoScenePrompt): the page's moment FIRST, and the hero
                         picture is called "only a character sheet … do not reuse its pose" – before, the model pasted the same hero
                         picture on every page and changed only the background. pageCamera = another camera on every page; faces stay away
                         from the top / bottom edge (phones crop the square to 4:3).
                         The book's words are written by the STRONGER text model (`quality: 'best'` → VITE_GEMINI_TEXT_FALLBACK_MODEL first,
                         the light one when busy / slow) – the owner's decision after a side-by-side test (Dec 2026). Hero texts (heroEnhancer:
                         bio + stats + translations) use the stronger model too, with LOW thinking (~3 s vs ~1 s light / ~5.6 s full
                         thinking; the light one made Hebrew mistakes and ignored the personality – side-by-side test, Dec 14 2026).
    videoService.ts      Image-to-Video (Veo) or `isFallback` → client-side FallbackMovie + Hebrew captions
    safety.ts            Kid-safety softening (Hebrew + English) and sanitizePrompt (no Hebrew to models)
    translate.ts         Offline Hebrew→English dictionary for free-text items in Mock Mode
    imageUtils.ts        storedImage: AI pictures are KEPT as small WebP (~⅓ smaller than JPEG, Dec 2026 – Supabase space; Safari can't write
                         WebP → JPEG; older pictures stay JPEG). asJpeg: every picture that LEAVES the app (download, share, Telegram,
                         hall) is JPEG – WhatsApp takes a WebP file for a sticker
    download.ts          Download hero image (SVG → PNG) and whole story as .zip (built-in zip writer, UTF-8 names)
    speechService.ts     Gemini TTS for "הקרא לי" (PLAIN Hebrew text only – no "Say …:" style, it gets read aloud; cache, 1 retry, prefetch).
                         EVERY HEBREW BOOK IS SHOWN WITH NIQQUD (the owner's decision, Dec 23 2026): addNiqqud = the stronger text model,
                         LOW thinking (~3 s a page), 12 s timeout, up to 3 tries (the last one only for the words still plain). niqqud.ts
                         mergeNiqqud lays the marks over the ORIGINAL text word by word (only ו / י may drop out – pointed spelling:
                         אייל → אַיִל), so the AI can never change a word; a word it could not point stays plain.
                         NEW BOOKS: generateStory points every page after the words are written, before onText (demo texts of a live book too).
                         The end page goes first – its niqqud of the heroes' names is given to all the others (one reading of a name).
                         The stored page text carries the niqqud; the title is SAVED plain (lists, file names, shares), its niqqud and the
                         end page's are in `Story.speech` (plain read-aloud text → pointed).
                         BOOKS WITHOUT IT (old, or a page that failed): services/storyNiqqud.ts – asked for when the book opens
                         (loadStoryNiqqud; also with the voice off), shown as it arrives (pointedStory: cover, pages, end page) and kept in
                         `Story.speech` (own books only); the PDF waits for it up to 15 s (storyWithNiqqud). The saved page text is
                         not changed – it is the key of the page's recording. The voice and the book share one call (niqqudOnce).
                         No AI at all (local demo mode) → demo books stay plain. English books: none. speakableText lives in services/speakable.ts.
                         Voice: the owner picks it on the admin page (config `voices.story`, default Erinome – chosen by ear;
                         data/ttsVoices.ts = api TTS_VOICES) + languageCode he-IL on every call
                         (without it the accent drifts to American from page to page).
                         Uses getSpeechProvider(): any Gemini key, even in demo mode. Device voice ONLY if it is Hebrew.
    activityPages.ts     Coloring page = the hero picture itself converted to line art by the AI (image-to-image,
                         same composition & details) – see .claude/skills/coloring-page. Without AI: traced hero +
                         canvas scene doodles. Frame with "דף צביעה" labels + stars; page orientation follows the art.
                         The AI line art (free) is saved per hero (storage `coloring`) so it is drawn only once.
    lineArt.ts           Pure image algorithms (edges, dark-line extraction, thicken, cleanup) – unit tested
    fill.ts              Tap-to-color bucket fill (walls from the original line art)
    puzzle.ts            Hero puzzle logic (shuffle with no piece in place, swap, solved) – free, no AI / credits
    maze.ts              Hero maze logic (perfect maze by randomized DFS, start top-right → goal bottom-left for Hebrew
                         readers, solve, finger-line extend / cut back – a MOVING finger cuts back only by walking back along the line, never through a wall) – free; mazePage.ts = the A4 maze page (PNG to print, one-page PDF to save)
    notices.ts           notifyHeroCreated / notifyStoryCreated: after a real (non-demo) hero / book, fire-and-forget POST
                         to /api/lab?action=hero-created / story-created → Telegram photo to the owner (published site only).
                         reportContent: "🚩 דיווח" (ui/ReportButton on the hero card, book and coloring page) → action=report
    longPress.ts         blockLongPressMenus (main.tsx): no browser long-press menu (Copy / Web search / Google Lens) in the
                         TWA – a way out to the web. Text selection is off in index.css; inputs and `.allow-select` (admin) opt in.
                         blockPinchZoom: no pinch / double-tap zoom (feels like an app) – viewport tag `user-scalable=no`
                         (Android / TWA) + `touch-action: pan-x pan-y` on html/body + iPhone gesture events stopped here
    pendingWork.ts       A BOOK / HERO CUT OFF HALF WAY IS NOT LOST (Dec 2026 – a child left the app while a book was drawn: no
                         book, credits gone). 1) This device: storage `pending` (types/pending.ts) holds the book being made –
                         saved after the words and after every page (generateStory `onCheckpoint`; `resume` draws only the
                         missing pages) – and the hero being drawn. When the lab opens it goes on by itself once (App →
                         that hero's books → StoryStudio), then by "להמשיך להכין את הספר"; no new book while one is pending
                         ("🗑️ לוותר" + ConfirmBubble drops it). Story id = the job id. 2) The server: every picture has a key
                         (ImageRequest.key → X-Picture-Key: book page "<job>-<page>", hero "<job>"); api/lab.ts marks it in
                         `kept_pictures` before drawing, keeps the answer, and the same key again returns it FREE (a request
                         for a key still drawing waits up to 45 s). kept-done deletes them after saving; older than a day are
                         deleted too. No table → works as before. screenHold.ts: while a hero / book is made the phone's
                         back button stays on the loader ("⏳ עוד רגע!") – a guard history entry, App asks handleGuardPop() first.
    profile.ts           "🧑‍🔬 הפרופיל שלי" (ui/ProfileDialog – from the account menu only; no greeting line on the home screen – the owner's decision): a NICKNAME (🎲
                         suggests one; cleanProfileName refuses rude / violent words), a PICTURE = a lab emoji only (PROFILE_EMOJIS –
                         the owner's decision: no heroes, never an uploaded photo; Google's photo shows until one is picked), girl / boy / either.
                         NO AGE (removed Dec 23 2026, the owner's decision: every book is written richly for everyone). Stored per user (storage `profile`, types/profile.ts) + cloud table `lab_profiles` (newer
                         copy wins). Used by: the header picture + name, the book cover
                         "✍️ מאת …" (`Story.author`, screen + PDF), and the book writer: `reader` {gender} + STORY_READER_RULE
                         (Hebrew forms) – only when set. The nickname is
                         never sent to the AI.
    certificate.ts       🏅 "התעודה שלי" (account menu → ui/CertificateDialog): an A4 landscape lab certificate on a canvas – the
                         nickname + emoji, gendered Hebrew title / text (certificateText, pure + tested), heroes / books counts, the 3
                         newest heroes, the date, פרופסור ינשופי's signature, a gold seal. PDF download / share only (no print – the owner's decision); APP language.
                         Needs a nickname ("🧑‍🔬 לבחור כינוי" opens the profile). Free – no AI, no credits.
    parentGate.ts        PARENT GATE (Google Play Families): a multiplication question (4–9 × 4–9) before grown-up actions;
                         one right answer keeps it open 5 minutes (memory only). hooks/useParentGate → `ask(action)` + `gate`
                         (ui/ParentGate = the dialog with its own number pad). Guards: 🙋 credit requests, sign-out, privacy
                         page, account deletion. 📤 Share is NOT gated (the owner's decision). New outward / grown-up actions must use it too.
    telemetry.ts         Our own monitoring (no third-party tracker – kids' app), signed-in users on the published site only:
                         reportError → `client-error` (activity log + 🐞 Telegram, the same error once an hour, 30 a day)
                         from window.onerror / unhandledrejection / ui/ErrorBoundary (friendly "oops" + reload);
                         trackStep → `funnel` (open, creator-1…6, hero-made, story-open, story-made; owner skipped) →
                         admin overview "🪜 איפה ילדים עוזבים?" (FunnelChart, admin-funnel). Funnel rows stay out of the activity list.
    source.ts            📣 Where new users come from: a link's `?src=` / `utm_source` is kept on the device on the first visit
                         (settings `source`, survives the Google sign-in) and sent once with request-access → activity
                         `source` + "📣" in the new-user Telegram → admin "📣 מאיפה הגיעו" (SourcesChart, admin-sources).
                         Share messages end with the CLEAN site link https://superlab-app.com (shareLink), no invite text and
                         no source (the owner's decision, Dec 2026 – no need to count share sign-ups for now). Older messages
                         used superlab-app.com/h · /b · /c: vercel.json still redirects them to `/?src=share-hero / share-book
                         / share-coloring` (captureSource reads them too) – keep that, those links are out in chats.
                         Never the vercel.app address. cleanSource is duplicated in api/lab.ts.
    (no intro movie)     The new-hero intro movie (heroIntro.ts / HeroCard/HeroIntro) was REMOVED (Dec 2026, the owner's decision):
                         when a hero is ready the card shows right away. In git history if ever wanted back.
    storyNudge.ts        First-book nudges for new users (never the owner / demo / no credits): ONE-TIME פרופסור ינשופי
                         invite on the hero card (from the FIRST hero – most new users made one hero and no book, Dec 2026; no book, credits ≥ a 3-page book; settings `storyInviteSeen`,
                         "📖 בואו ננסה סיפור!" / "אולי אחר כך" + a ring on the 📖 tile); creator step 1's first tip warns when
                         one more hero leaves too little for a book; story form starts at 3 pages when 5 can't be paid for
    hall.ts              🏛️ HALL OF HEROES (Dec 2026, stage 1 of 4): a shared hall – every child may show ONE hero a week (a new one
                         replaces the old; week = Friday 12:00 Israel time, api/lab.ts hallWeek). Every entry waits for the OWNER's
                         Telegram ✅ / ❌ (the owner's own: at once); only approved ones are shown, by nickname + lab emoji only (a
                         nickname is a must). The hall keeps its OWN copy (table `hall_entries`: hero JSON + picture), pictures via
                         `hall-picture` (public, CDN-cached). 🚩 on a hall hero → the owner gets a "🗑️ take it out" button (then it
                         can't come back that week); a blocked user leaves the hall. No parent gate (the owner's decision – every
                         entry is pre-approved, no free text). Door = the 4th home door (royal red + gold), shown when config
                         `features.hall` is on – the owner always sees it (to try it first). Local dev without accounts = a demo
                         hall of this device's heroes. components/Hall: HallOfHeroes (the hall + "my hero" + add / change a hero
                         right inside the hall; also "🏛️ להציג בהיכל" on the hero card → the hall opens with that hero offered), HallHeroPicker, HallHeroView (any hero big, arrows / keys go through the hall).
                         ⚔️ DUELS (stage 2): "⚔️ לדו-קרב!" in the hall (2+ other heroes) → Hall/HallDuel: the server draws two hall
                         heroes (`hall-duel`, pickDuel: fewest duels first, never the child's own, not a pair seen today, table
                         `hall_duels`) + a battle question (data/hallQuestions.ts = api HALL_QUESTIONS, 17 – the owner removed
                         friends / baby animal / bedtime hug; words in i18n `duel.q.*`). A tap = `hall-vote` (only a duel drawn for
                         that child, once, within 30 min); the first 20 a day (Israel day) are counted → `hall_add_result` RPC adds
                         duels / wins atomically; after 20 a "see you tomorrow" screen – no more duels that day (the owner's decision; the local demo hall never stops – its counter starts again). Shows "X% picked this hero" (from 3 duels).
                         🦉 פרופסור ינשופי READS THE QUESTION the moment a duel shows (services/hallVoice.ts; tap the owl = again):
                         the 17 × he/en questions are recorded ONCE on the admin page (Settings → 🎙️ קולות הקראה: the books' voice +
                         the professor's, `voices.questions`, default Sadaltager; "▶️ להשמיע" samples) into table `hall_voices` and
                         served to all by `hall-voice` (public, CDN-immutable; &v = voice + fingerprint of the read text – a new voice /
                         wording = a new file, missing → silent). Hebrew is read WITH niqqud (HALL_QUESTION_SPEECH_HE, never shown; a
                         test checks the letters). The tap that opens a duel unlocks the phone's audio (unlockHallVoice). Obeys 🔊.
                         "My hero" shows its duels / wins – no ranking. Free, no AI. Demo hall: pretend duels.
                         👑 WEEKLY WINNER (stage 3): the week closes Friday 12:00 – Vercel cron (vercel.json `crons`, Friday 10:20 UTC →
                         `hall-close`; CRON_SECRET when set) and, as a backup, the first `hall` visit after it (closeHallWeek, once a
                         week: table `hall_winners`, one row a week, insert-if-missing → only one Telegram). pickWinner = the best win
                         share among heroes with ≥ HALL_WIN_MIN_DUELS (10) duels; tie → more duels → sent first. The owner gets the
                         picture + "✅ לאשר כגיבור השבוע" / "❌ לא השבוע" (`hall-winner`, HMAC-signed, atomic – a second tap does nothing).
                         TWO STEPS (the owner's decision, Dec 15 2026 – not sure every winner should get credits): ✅ gives only the crown +
                         the top of the hall, then a SECOND Telegram question "🪙 כן, +5 קרדיטים" / "🚫 בלי קרדיטים" (d=gift / nogift,
                         `hall_winners.prize`: null = not decided, 0 = none) – only "gift" adds HALL_WIN_CREDITS (5) with the gift pop-up.
                         Approved → `champion` at the top of the hall all next week (HallChampionCard: gold podium, crowned picture, win %;
                         "🎉 הגיבור שלכם ניצח!" for the winner, with the credits only when given) and `crown` in the config answer → 👑
                         right NEXT TO the child's ProfileAvatar (header + profile dialog) for that week only (no floating crown on the champion card; its title: "גיבור ההיכל של השבוע"). No hero with enough duels → a short note, no winner. Demo hall: a pretend champion.
                         🛠️ ADMIN TAB "🏛️ היכל" (stage 4, Admin/HallPanel): this week's numbers, the winner waiting for ✅ / ❌ (same
                         step as Telegram – decideHallWinner), entries waiting for approval, "the race" (hallRanking = pickWinner's
                         order; the OWNER only – kids never see a ranking), rejected / removed, and the winners so far. Every button
                         asks first (ConfirmBubble). Server: admin-hall, admin-hall-picture (any status, owner session → blob URL),
                         admin-hall-entry (✅ ❌ 🗑️ = HALL_DONE), admin-hall-winner. Deleting an account blanks its winner row (hero /
                         nickname / entry) – the row stays so the week is not closed again. Privacy policy (he + en): "#hall" section +
                         "My profile" item.
                         🧪 LAB HEROES (the owner's decision – a live hall from day one): on the admin tab the owner puts up to 4 of
                         their OWN heroes in the hall (`admin-hall-lab` / `-remove`): hall_entries rows with week = 'lab' (HALL_LAB)
                         and NO user_id – in every week's hall (after the children's) and in duels, shown by the OWNER's own nickname +
                         emoji from "🧑‍🔬 הפרופיל שלי" (copied when added, refreshed whenever the admin hall tab opens – the owner's
                         decision, Dec 2026; no nickname yet → "by 🦉 פרופסור ינשופי"; `house`, services/hall inventorOf), but they NEVER win (the week's winner comes from that week's children's
                         rows only); their duels / wins start again when a week closes.
                         👑 WINNER BY HAND (mostly for the launch – to show what a winner looks like): "👑 להציג כמנצח" on any hall /
                         lab hero → `admin-hall-champion` writes last week's hall_winners row (approved, `manual`, prize 0 – no
                         credits; a child's hero gives its child the crown); "🚫 להוריד" → `admin-hall-champion-clear`. A champion
                         with no duels hides the "% wins" pill.
                         POLISH: the phone's back button closes the picker / duel / a hero shown big / the champion first, then leaves
                         the hall (hooks/useBackLayer – see services/backLayers.ts); the hall loads again when the app returns to the
                         screen (an approved hero shows up).
    backLayers.ts        The phone's BACK BUTTON inside a screen: App.tsx keeps ONE back stack of screens AND inner layers (a picker,
                         a duel, a dialog…). hooks/useBackLayer(open, close): while open, "back" calls close and the screen stays;
                         closed by its own button → its history entry is taken away; the screen left with it open → a "dead" entry
                         that "back" skips. Use it for any new view that opens over a screen.
    pwa.ts               registerServiceWorker (production build only) → public/sw.js: pages network-first with a Hebrew
                         offline screen, /assets + /icons cache-first, /api and other sites never touched
    share.ts             "📤 שיתוף": hero picture / coloring page / book (ONE file: the same A4 PDF book as the
                         download, storyPdf.ts – not a pile of pictures) → the phone's share sheet (WhatsApp) with a short Hebrew message; no file
                         sharing → download + WhatsApp Web with the message
    print.ts             Print one image on an A4 page via a hidden iframe (landscape / portrait follows the picture)
    sound.ts             Lab sound effects synthesized with Web Audio (pop, whoosh, page, splash, hoot, fanfare);
                         obeys the `sounds` setting (🔊 in the account menu, every screen size)
    random.ts            Seeded RNG / ids (mock output is deterministic per draft + variant)
    providers/           Transport only: gemini.ts, openai.ts, types.ts (LiveProvider, fetchJson, AiError)
    mock/                Mock engine: SVG hero images, funny Hebrew texts, sample stories
  data/                  Static option lists (animals, powers, outfit, arenas…) with Hebrew + emoji.
                         catalog.ts applies the admin's additions (appended to the same arrays) and hidden items
                         (kept for old heroes, left out of the pickers – creator uses visible*())
  hooks/                 useHeroes (storage-backed state), useSpeech (he-IL TTS)
  components/
    ui/                  Shared kid-UI primitives (Button3D, Chip, StarRating, Loader…)
                         ConfirmBubble: a small "are you sure?" speech bubble above the tapped buttons (gallery 🗑️ delete,
                         every admin credit change); ConfirmDialog = the full-screen version (redraw / edit)
                         LabLoader (hero wait: spinning animals + 🧪 + messages; `expectedMs` adds a neon tube filling BY TIME –
                         tubeProgress.ts eases toward 92%, never full before the hero is in; no "ready" text, the card follows;
                         a book passes `steps` = write + every page + voice, each a real share of the tube, BOOK_STEP_MS per step).
                         🧩 PUZZLE WHILE WAITING (Dec 2026, books only): `game` → "לשחק בפאזל בינתיים" opens PuzzleBoard `compact` in the
                         loader, the tube above it. A finished book NEVER cuts the puzzle off: it is saved, "📖 הספר מוכן! לפתוח אותו"
                         takes the tube's place (fixed height – the board must not move) and a tap / the phone's back button opens it.
                         Not playing → the book opens by itself, as before
    Creator/             Powers, wear and gear: at most 3 each (MultiChipPicker `max`). "Secret lab" look (ui/SecretLab: dark neon backdrop + door sign). 6-step wizard (animals → powers → wear + colors → weapons & gadgets → personality (always
                         shown, own step) → name & style) with "פרופסור ינשופי" tips (ui/LabGuide); AnimalGrid: the two flasks float in a sticky
                         tray at the bottom (above "הבא") while scrolling the animals, with ⇄ (swap head / body) and
                         🎲 (two random animals – the only "surprise me") between them; head / body = an always-shown light
                         round badge in the empty corner beside each flask's neck (PartIcon: the head or the body
                         filled with the flask's "liquid" – 3D shading, rising bubbles, the liquid flows to the other part on ⇄; masks are moved by SVG attributes, never CSS transforms – Chrome won't repaint them). The tray has a FIXED size (fixed slot widths, 2-line names). No "AI decides"
                         button any more (`free` layout is kept for old heroes only).
                         No live preview (emoji sketches looked bad) – keep it that way.
    HeroCard/            Hero reveal: Hebrew name ABOVE a tilting collectible card (HoloCard: NO foil / glare over the picture – the owner's decision, Dec 2026,
                         rarity + stats footer under the picture – never over it), activity tiles
                         (📖 סיפור / 🖍️ דף צביעה / 🧩 פאזל / 🌀 מבוך) + small share / 🏛️ show in the hall (red + gold, like the
                         hall's door) / download / report. Heroes auto-save (no badge). NO redraw / edit buttons (removed Dec 2026 –
                         the owner's decision: the card was too busy).
    Activities/          ActivityStudio → ColoringBoard (tap-to-color on screen, print, download) or PuzzleBoard (🧩 the hero
                         picture in 3×3 / 4×4 / 5×5 pieces: tap two to swap or drag; placed pieces lock; grid is dir=ltr) or MazeBoard
                         (🌀 6×6 / 9×9 / 12×12 SVG maze: draw the way with a finger or arrow keys, 💡 hint, print / download)
    Gallery/             Saved heroes grid
    StoryStudio/         Story form (8 places + "מקום אחר" in 3×3, 6 story kinds in 3×2; length 3 / 5 / 10 pages). Optional extras
                         (StoryExtras: FoldPick / IdeaNote) start as buttons → a tile grid → only the choice stays on screen
                         (tap it to change; tap again in the grid to remove). "🤝 להביא חבר" = a second gallery
                         hero joins: both bibles in every page prompt (buildDuoScenePrompt, main hero's style), both pictures
                         as references, `story.friend` → the book is on both heroes' shelves) + StoryBook: a big real book – 2:1 spread of square pages with
                         3D page turns around the spine (md+), single page on phones, side arrows, fullscreen button;
                         BookPages = cover/text/image/end pages; BookFrame = the storybook around them (ruby leather
                         hardcover, gold frame + corner caps, spine, ribbon, page-edge stacks thicker on the read side,
                         turn shadows on the still pages + shading on the turning leaf). "Turn me" nudge = the REAL next page lifts ~20° and settles
                         back (once per page, 2.5 s after the cover / 10 s after a page; never after a drag, while reading aloud,
                         or with reduced motion) – a tap or drag carries on from it. No separate corner badge (looked detached).
                         Page turns are driven by ONE progress value (0 → 1): the arrows / a tap animate it, a finger or the
                         mouse DRAGS it (the page follows; release past ~40% or a flick finishes, else it falls back; the
                         click after a drag is ignored). Reduced motion: no drag, a plain swipe / instant turn
                         🌙 BEDTIME ("לפני השינה" in the book's toolbar): the book reads itself – each page aloud (useSpeech
                         `onEnd` = a reading that ended by itself), a breath, the page turns, up to the end page → "לילה טוב!"
                         (a tap = lights on). The room goes dark (BedtimeSky over the header), the pages warm + dimmed, the
                         screen stays on (services/wakeLock.ts). No voice → the pages turn after a quiet pause (bedtime.ts)
    VideoStudio/         Short video builder + FallbackMovie – FROZEN (FEATURES.video = false), code + tests kept
    Admin/               Owner-only admin page (lazy chunk): overview + 14-day chart, users (approve / block, their heroes,
                         books, coloring pages, activity), activity log, 🛒 purchases, 🏛️ hall, content editor (add / hide animals, powers,
                         wear, gear, personality), settings (feature switches, AI limits, announcement banner)
    AdventureHub.tsx     Stage-2 menu (story / video) + the hero's saved stories
    Home.tsx             Home doors: 🧪 the lab = the BIGGEST door; "גיבורי-העל שלי" and "📚 הסיפורים שלי" = two EQUAL doors
                         (SideDoor + Fan: a fixed-size fan of the 3 newest cards / covers + count). Phones: the page fits one
                         screen – lab on top (1.35fr), the two doors as rows (text start, fan end), the owl beside the title.
                         sm+: lab on the start side over two rows, the two doors stacked beside it. Titles never wrap.
    StoriesShelf.tsx     "📚 הסיפורים שלי" – from the home screen's stories door (hidden when features.story is off): every book of the gallery heroes (read + read-aloud, PDF, 🗑️ with
                         ConfirmBubble) and "📖 סיפור חדש!" → first "מי הגיבור של הסיפור?" (pick a hero) → the usual story form.
                         Opens AdventureHub with `initialStory` / `direct` – its back button returns to the shelf
    AuthGate.tsx         Sign-in with Google / waiting-for-approval / loading screens (secret-lab door) → App per user
  test/setup.ts          Vitest setup (jest-dom, cleanup, localStorage reset)
api/lab.ts               THE SERVER (one Vercel Function, region bom1 = Mumbai, next to the Supabase database – vercel.json `regions`;
                         in iad1 every database step crossed the world): Gemini proxy for approved users, request-access → Telegram
                         alert to the owner, signed approve link (HMAC), status. Secrets only here. Tests: api/_tests.
                         Served locally by a Vite dev middleware (vite.config.ts). Deploy steps: DEPLOY.md
supabase/schema.sql      profiles (approved flag, set only by the server), heroes / stories / coloring_pages (JSON per
                         row) – Row Level Security: own rows only, and only once approved. Admin: app_config (settings +
                         content), activity (log: server writes AI calls / visits / access, triggers log new creations),
                         admin_overview() / admin_user_stats() / images_today() – service role only
public/manifest.webmanifest + public/icons/  Installable app (PWA, Hebrew RTL, standalone) – the base of the Google Play app (TWA)
android/                Google Play app = TWA of the live site https://superlab-app.com (own domain on Vercel; www redirects to it).
                         Keep superlab-omega.vercel.app serving the site WITHOUT a redirect – app versions ≤ 1.0.1 open it. Bubblewrap project, package com.magen86.superlab.
                         twa-manifest.json is the source of truth (`npx @bubblewrap/cli update` regenerates the project).
                         Build: `gradlew.bat bundleRelease assembleRelease` (JAVA_HOME = Temurin 17), then `sign.ps1` (asks
                         the upload-key password; the keystore lives OUTSIDE the repo in C:/Users/APTDM/superlab-android-key).
                         Bump appVersionCode for every upload. Display = fullscreen-sticky (DISPLAY_MODE sticky-immersive in
                         AndroidManifest: no status / navigation bars; a swipe shows them briefly). Build output, *.aab / *.apk and keys are gitignored.
                         Version 4 (1.0.3) = Play Billing (`features.playBilling` + `enableNotifications: true`, which Bubblewrap requires for it):
                         billing library, PaymentActivity / PaymentService, DigitalGoodsRequestHandler in DelegationService.
store/ (gitignored)      Google Play assets per language: store/he + store/en – the same six 1080×1920 phone screenshots
                         (01 card, 02 book, 03 coloring, 04 animals, 05 powers, 06 name & style – the same Lion-Eagle hero, book
                         and pictures in both) + feature-graphic.png 1024×500. Made with headless Chrome (puppeteer-core) at
                         360×640 ×3 from the local dev server.
public/.well-known/assetlinks.json  Links the app to the site (full screen, no address bar): Google Play's app-signing keys
                         SHA-256 (Play Console → מוגן על ידי Play → חתימת אפליקציה: the "מפתח קלאסי" 5F:35… and the key in
                         Play's suggested Digital Asset Links JSON 39:52…, and F1:09… from "העתקת כל טביעות האצבע") + the upload key's
                         (07:B7…). Keep all of them.
vercel.json              Vercel build + function settings
```
Tests live next to the code they test as `*.test.ts(x)`.

## Architecture rules
- Components never call `fetch`, `localStorage` or `indexedDB` directly – go through `services/`.
- `aiService` must work end-to-end with **no API keys**: Mock Mode is auto-enabled when keys are missing
  or when the parent-settings "מצב הדגמה" toggle is on.
- Every hero stores a `characterBible` (English). All image/video prompts are built from it so the
  character stays consistent across scenes.
- Style anchors never dictate a pose ("natural expressive body language"; epic = "movie still", not "poster") – the pose
  comes from heroScene. Only the locked pixar sentence keeps "heroic dynamic pose".
- Every image/video prompt ends with the hero's style anchor (`STYLE_ANCHORS` in `promptBuilder.ts`): `epic` (the creator's default – first tile), `comic`,
  `pixar` (the exact sentence from the ai-character-consistency skill), `anime`, `plush`, `clay`, `pixel` or `crayon` (+ the retired
  `watercolor`). Tests lock the pixar sentence. STYLES REWRITE (Dec 16 2026, the owner's decision – the eight looks blurred together):
  each anchor names its medium, line, color, light, texture and what it is NOT; the shared words (STYLE_COMMON) are written once;
  and every picture prompt OPENS with a short `STYLE_LEADS` sentence + "Art style: <the anchor>." (styleLead – found by the stored
  anchor, so a hero made before the rewrite gets no lead and keeps its old anchor: its new books look like its picture). A side-by-side
  test (hero-tests/styles-2026-12-16) showed a lead alone was too weak; the hero description no longer says "cartoon" (bodyPlan
  "A heroic hybrid…", "glowing magic effects") – that word pulled every style to the same painted look. Epic has no fixed time of day
  (heroScene picks it). Pixar still comes out 2D-painted on nano-banana-3 (the model's limit; its sentence stays locked).
  `watercolor` was replaced by 🧸 `plush` (בובת פרווה – few kids picked it): `retired` in ART_STYLES (name kept for old heroes),
  the creator shows PICKER_STYLES. Pixar's tile emoji is 🎬 now (🧸 = plush).
- Exception: coloring-page prompts (`buildColoringPrompt`) end with `COLORING_PAGE_ANCHOR` (black & white
  line art) instead of the color style anchor.
- Empty hero name → plain `defaultHeroName` ("תוכי-צבי"), never a blended made-up word. "הצע לי שם" uses whole animal names.
  Word lists, no AI (mock/heroTexts suggestName): titles / nicknames / roles agree with the animal's Hebrew gender and "the" is said
  right for names of several words (mock/hebrewNames.ts – a new feminine built-in animal or a new nickname goes there too); no name
  comes back, the two animals take turns and no pattern comes twice in a row.
- Safety: violent / scary input is softened to a comic, friendly version before it reaches any model.
- API keys come only from `.env.local` (`VITE_*`, see `.env.example`); never commit keys.
- Published site = `VITE_AI_PROVIDER=proxy` + accounts: Google sign-in (Supabase) → new users get in automatically and the
  owner gets a Telegram notice (no buttons). Blocking is done on the admin page (`profiles.blocked`: blocked users are
  never let in again automatically; the admin page can undo it) → `AuthGate` lets the user in. Each user's heroes/books/coloring are scoped locally (`setStorageScope`) and synced to the
  cloud (`services/cloud.ts`). Gemini calls go to `/api/lab?action=generate` with the session token. No settings panel.
  Without `VITE_SUPABASE_URL` (local dev) there is no sign-in and the app opens directly. Video is never proxied.
- Admin page: only for `ADMIN_EMAIL`. Its row in the account menu (every screen size) is just a hint (`isAdmin()` from the config call) – every
  `admin-*` action re-checks the session email on the server. Config is validated by `sanitizeConfig` (server) and
  `normalizeConfig` (client); keep `src/types/appConfig.ts` and the server's `AppConfig` in sync. The daily picture
  cap is per user (activity log), set on the admin page.
- CREDITS: every AI picture costs `config.credits.perImage` (default 1) credits – hero / redraw / edit = 1, story = 1 per page;
  coloring pages, text and read-aloud are FREE (the owner's decision: the server spots a coloring page by
  `COLORING_ANCHOR` + a reference picture – `isColoringRequest` – it still counts toward the daily picture cap). Charged ONLY on the server (`spend_credits`,
  atomic, before drawing; refunded if the picture fails; 402 when short). The client checks first (`creditsMissing`),
  shows prices (`CreditCost`) and the balance (`CreditBalance`), never turns a 402 into a mock hero. New users get
  `signupGift` (default 5) once (`grant_welcome`). The owner changes anyone's credits (own too) on the admin page.
  "🙋 לבקש עוד קרדיטים" (`RequestCreditsButton`: in `NoCreditsNotice` and the header balance) → `request-credits` →
  Telegram to the owner with +5 / +10 / +20 buttons (`grant-credits`, HMAC-signed, valid once per request: an atomic
  claim (PATCH only while `credit_request_at` still holds the request time) – a double-loaded link never adds twice) via
  `profiles.credit_request_at`; at most one request an hour.
  BUYING CREDITS (Google Play Billing, only inside the Play app – TWA v4+): packs `src/data/creditPacks.ts` = `CREDIT_PACKS` in
  api/lab.ts (credits_5 / 12 / 25 / 50, a test keeps them equal; prices come from Google). services/billing.ts: Digital Goods API
  + Payment Request (`https://play.google.com/billing`); `canBuyCredits()` = inside the TWA AND config `billing` (the server has
  `GOOGLE_PLAY_SERVICE_ACCOUNT`). ui/BuyCredits ("🛒 לקנות קרדיטים", behind the PARENT GATE) REPLACES "🙋 לבקש" in
  NoCreditsNotice and the balance popover (the owner's decision: the Play app = buy only, never "🙋 לבקש" – billing.inPlayApp: Play Billing there, or the `android-app://` referrer kept in sessionStorage; useCanAsk). `purchase` action: verify the token with the Play Developer API (service-account
  JWT), `record_purchase` (table `purchases`, unique token → credits added ONCE; -2 = already), then acknowledge + consume;
  Telegram "🛒" (license-tester buys marked 🧪). AuthGate calls `restorePurchases()` after sign-in (a purchase whose server call
  was lost is granted then). Admin tab "🛒 קניות" (PurchasesPanel, `admin-purchases`; net ≈ price / 1.18 × 0.85). Setup: DEPLOY.md.
  OWNER GIFT NOTICE: every owner grant (admin page add / set UP – only the added part, never the owner's own balance –
  and the Telegram buttons) is noted on the profile (`note_credit_gift` → `profiles.credit_gift`, deploy-safe: failures
  ignored). `config` / `credits` return it as `gift`; the app (`receiveGift` in appConfig.ts) shows the big
  "🎉 קיבלתם N קרדיטים!" pop-up (ui/CreditGift) once and right away calls `credit-gift-seen` (`seen_credit_gift`
  subtracts only what was shown). The balance is re-checked when the app returns to the screen and every 2 minutes
  (`watchCredits`). The welcome gift and refunds of failed pictures are never gifts.
- ONLY GOOGLE users are let in automatically (and only a Google account can be the owner – `SessionUser.google`).
  Email + password accounts – the Google Play reviewers' test account, created by the owner in Supabase (Authentication →
  Users → Add user, auto-confirm) – sign in via the folded "🧪 כניסה לבודקים" on the sign-in screen and wait for the
  owner's approval on the admin page (one Telegram notice).
- GOOGLE PLAY rules (the app ships as a TWA of the site): every AI picture / book has "🚩 דיווח" (ReportButton →
  Telegram photo + reason to the owner, 10 an hour); signed-in users can delete their account in the app (account
  menu – tap the picture in the header, on every screen size – "🗑️ מחיקת החשבון", next to "🔒 מדיניות פרטיות"; no
  footer – signed out, the policy link is at the top of the sign-in screen), two confirmations → `delete-account` → `delete_account()` in the database: the auth user and, by
  cascade, all their data; only a sha256 email fingerprint stays in `private.deleted_accounts` so re-joining gives no
  second welcome gift and keeps a block). The web deletion link is `/privacy.html#delete`. The owner account can't be deleted.
- Owner notices on Telegram: a visit (config call of an approved user, at most once per 30 min per user – checked in the
  activity log), every new / redrawn hero with its picture (`hero-created`) and every new book (`story-created`:
  title, heroes, pages + its first real AI picture; demo books are not reported) – 3 a minute / 40 a day per user,
  heroes and books counted apart. The owner's own visits, heroes and books are not reported.
  GOOGLE REFUSES (`isGoogleAccountProblem` in api/lab.ts: 401/402/403, a bad key / billing off, a 429 about prepaid
  credits / spend cap / per-day / limit 0 – never a per-minute rate limit) → "🚨" Telegram alert, at most once an hour.
- Read-aloud recordings are kept in IndexedDB (`saveSpeech`, newest 300 pages) – each page is paid for once per device.
  A NEW book is recorded while it is made: `generateStory` reports its words (`onText`) before drawing, StoryStudio
  records cover → pages → end (`bookSpeechTexts`, the same texts StoryBook reads) slowly while the pictures are drawn
  (one page per 10 s – the voice never takes the pictures' per-minute quota), then at full speed with a
  "🎙️ מכינים את ההקראה N מתוך 3" step; the book opens as soon as the cover + first two pages are recorded
  (`VOICE_READY_BEFORE_OPEN`; at most 60 s more, at once if a page fails even after its retries) – the rest is recorded
  by the open book in the background while the child reads. A busy voice (429) is retried twice, 20 s apart; niqqud is cached so retries don't redo it.
  Note: Google's TTS quota is small (a few recordings a minute / per day on low tiers) – that, not our code, is the limit.
  When a book opens, StoryBook prepares the voice of every page still missing in the background (`prefetchAllSpeech`,
  one page at a time, in reading order), so "הקרא לי" starts instantly.
- OPEN MODE (temporary, the owner's decision): while Supabase is not configured on the server, `/api/lab` serves AI to
  everyone without sign-in (per-IP rate limit, `MAX_IMAGES_PER_DAY_OPEN` = 20). Configuring Supabase closes it automatically.
  The Vercel build fails on purpose if `VITE_GEMINI_API_KEY` / `VITE_OPENAI_API_KEY` is set there.

## Visual direction (from `Sample/` reference images & videos – decided with the user)
- **Fusion body layout = the child's choice** (`fusionLayout` on the hero): `top-bottom` (animal 1 gives
  head/arms/wings/upper torso, animal 2 gives the body), `bottom-top` (swapped), or `free` (AI decides, old heroes only).
  The body animal picks the body plan (services/bodyPlan.ts, Dec 2026): a four-legged animal → centaur (the look of all
  samples), an animal that stands up → upright hero, sea animals → tail / tentacles. The chosen layout is written explicitly into the
  CharacterBible `visualSummary` so the body plan never drifts between scenes/videos.
- **Art style = the child's choice** (`artStyle` on the hero), default **epic** ("גיבור על", the first tile – the owner's decision, Dec 2026; it was comic before):
  - `comic` – classic 2D comic book: thick black ink, flat colors, halftone dots, a wordless starburst (like "KIKI").
  - `pixar` – the skill's fixed 3D Pixar anchor sentence.
  - `epic` – cinematic semi-realistic hero art, but kept bright & friendly (never dark/grim).
  - `anime`, `plush` (soft stuffed fabric toy – gear is plush too), `clay` (claymation), `pixel` (retro 16-bit game), `crayon` (kid drawing) –
    extra kid-friendly styles. Every style in `ART_STYLES` must have an anchor in `STYLE_ANCHORS` (a test enforces it).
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
- Hebrew first, English being added (`src/i18n`): new UI text goes into he.ts + en.ts and is read with `useT()`. `<html lang/dir>` follows the language. Use logical Tailwind utilities
  (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`) – never `ml/mr/pl/pr/left/right`
  unless intentionally physical. Back / next arrows are drawn for RTL and get `ltr:-scale-x-100` so they flip in English.
- Fonts: `Rubik` (body, `font-sans`) and `Varela Round` (headings, `font-display`), loaded in `index.html`.
- One color identity for the whole app: "secret lab" – dark night header with neon cyan glow (`lab-night`,
  `lab-neon`), soft lab-purple/cyan background with a faint grid (`lab-mist`), bright `lab-*` accents for buttons.
- Kid-friendly comic look: big buttons with the 3D press effect (`.btn-3d`), rounded corners,
  soft shadows (`.card-comic`, `shadow-soft`), bright `lab-*` palette colors.
- Every label/button gets an emoji or icon next to the text (accessible for pre-readers).
- Minimum touch target ~48px. Fully responsive: desktop + iPad portrait & landscape + phone.
  Creator is a step-by-step wizard (one question per screen, big "הבא" / "הקודם"), no live preview.
  Keep screens uncluttered: free-text / optional fields hide behind a "➕ משהו אחר" / "(לא חובה)" button.
- Icon-only buttons need `aria-label` in Hebrew. Decorative icons get `aria-hidden`.
- NAVIGATION (the owner's decision, Dec 2026): the header's 🧪 flask = the main page; the first time a child is on the
  gallery / stories shelf / an activity / the hall (App HOME_HINT_VIEWS – never over the wizard, a new hero's card or a book),
  פרופסור ינשופי's one-time bubble under it says so (ui/HomeHint, settings `homeHintSeen` – closed by a tap or by using the
  flask). Tried and refused: a back arrow in the header (the credits live there), a 🏠 badge on the flask, a back / home row
  at the top of every screen. Screens keep their own back buttons; the hall has none at the top.

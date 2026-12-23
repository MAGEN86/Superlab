import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen, Check } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ARENAS, CUSTOM_ARENA, PAGE_COUNTS, STORY_LOADING_MESSAGES, STORY_TONES, VILLAIN_IDEAS } from '../../data/adventureOptions';
import { useAppConfig } from '../../hooks/useAppConfig';
import { speakableText } from '../../hooks/useSpeech';
import { creditsMissing, refreshCredits } from '../../services/appConfig';
import { defaultPageCount } from '../../services/storyNudge';
import { notifyStoryCreated } from '../../services/notices';
import { trackStep } from '../../services/telemetry';
import { isOutOfCredits, pictureFailMessage, PictureFailedError } from '../../services/providers/types';
import { liveSpeechAvailable, prefetchAllSpeech } from '../../services/speechService';
import { loadHeroes, saveStory } from '../../services/storage';
import { clearPendingBook, isRunning, markRunning, markStopped, pendingBook, savePendingBook, takeAutoResume } from '../../services/pendingWork';
import { holdScreen, subscribeBlockedBack } from '../../services/screenHold';
import { playSound } from '../../services/sound';
import type { PendingBook } from '../../types/pending';
import { ConfirmBubble } from '../ui/ConfirmBubble';
import { bookSpeechTexts, generateStory, twoNames } from '../../services/storyService';
import type { Hero, Story, StoryArenaId, StorySettings, StoryTone } from '../../types/hero';
import { useProfile } from '../../hooks/useProfile';
import { storyReader } from '../../services/profile';
import { PuzzleBoard } from '../Activities/PuzzleBoard';
import { Button3D } from '../ui/Button3D';
import { CreditCost, NoCreditsNotice } from '../ui/CreditCost';
import { LabLoader } from '../ui/LabLoader';
import { StoryBook } from './StoryBook';
import { FoldPick, IdeaNote, PickTile, type PickItem } from './StoryExtras';
import { useLang, useT } from '../../hooks/useLang';
import { arenaLabel, loadingMessages, toneLabel, villainName } from '../../i18n/options';

/**
 * The read-aloud is recorded WHILE the pictures are drawn, slowly (one page every 10 s, so the voice never takes the
 * per-minute AI quota from the pictures), then at full speed. The book opens as soon as the cover and the first two
 * pages can be read (at most 60 s more, and at once if a page could not be recorded even after its retries); the
 * rest is recorded in the background by the book itself while the child already reads and listens.
 */
const VOICE_GAP_WHILE_DRAWING_MS = 10_000;
const VOICE_MAX_WAIT_MS = 60_000;
/** Recordings ready before the book opens: the cover + the first two pages. */
const VOICE_READY_BEFORE_OPEN = 3;
/** About one book step (writing the words, one page picture, the first voice pages) – paces the loader's tube. */
const BOOK_STEP_MS = 13_000;

interface StoryStudioProps {
  hero: Hero;
  /** Open an already saved story directly in the book view. */
  initialStory?: Story;
  onBack: () => void;
  /** Called after a new story was generated and saved. */
  onSaved?: (story: Story) => void;
  /** Another hero's book is still being made: open that hero's books (it goes on there). */
  onOpenPendingBook?: (hero: Hero) => void;
}

function BigChoice({ selected, onClick, emoji, label }: { selected: boolean; onClick: () => void; emoji: string; label: string }) {
  return (
    <motion.button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      whileTap={{ scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className={`flex min-h-[96px] flex-col items-center justify-center gap-1 rounded-2xl border-[3px] p-2 text-center text-base font-bold sm:text-lg ${
        selected ? 'border-lab-ink bg-lab-purple text-white ring-4 ring-lab-yellow' : 'tile-soft border-lab-purple/25 hover:border-lab-ink/50'
      }`}
    >
      <span className="text-4xl leading-none" aria-hidden>
        {emoji}
      </span>
      {label}
    </motion.button>
  );
}

function Question({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-display text-center text-2xl font-black">{title}</h3>
      {children}
    </section>
  );
}

/** Villain ideas as picture tiles: "רובוט שובב 🤖" → label + emoji. */
const VILLAIN_ITEMS: PickItem[] = VILLAIN_IDEAS.map((idea) => {
  const cut = idea.lastIndexOf(' ');
  return { id: idea, label: idea.slice(0, cut), emoji: idea.slice(cut + 1) };
});

/** The book still being made on this device – unless its hero is gone (then it is dropped). */
function livePendingBook(): PendingBook | null {
  const book = pendingBook();
  if (book && !loadHeroes().some((h) => h.id === book.heroId)) {
    clearPendingBook(book.jobId);
    return null;
  }
  return book;
}

/** Story builder: three quick picture questions → a picture book with page turns. */
export function StoryStudio({ hero, initialStory, onBack, onSaved, onOpenPendingBook }: StoryStudioProps) {
  const t = useT();
  const lang = useLang();
  // Drop-off stats (admin page): the story form was opened.
  useEffect(() => trackStep('story-open'), []);
  const [arena, setArena] = useState<StoryArenaId>('future-city');
  const [customArena, setCustomArena] = useState('');
  const [villain, setVillain] = useState('');
  const [villainOpen, setVillainOpen] = useState(false);
  const [editingVillain, setEditingVillain] = useState(false);
  const [villainDraft, setVillainDraft] = useState('');
  /** A villain the child typed (not one of the ideas). */
  const customVillain = villain !== '' && !VILLAIN_IDEAS.includes(villain);
  const [plot, setPlot] = useState('');
  const [tone, setTone] = useState<StoryTone>('funny');
  /** Other heroes from the gallery who can join the story. */
  const [friends] = useState<Hero[]>(() => loadHeroes().filter((h) => h.id !== hero.id));
  const [friendId, setFriendId] = useState<string | null>(null);
  const friend = friends.find((h) => h.id === friendId) ?? null;
  /** A book started earlier and not finished (the app was closed / the drawing stopped) – it goes on, no new one meanwhile. */
  const [pending, setPending] = useState<PendingBook | null>(() => livePendingBook());
  /** The book being made now: its friend (loader emojis) and its number of pages (loader tube). */
  const [making, setMaking] = useState<{ friend: Hero | null; pages: number } | null>(null);
  const [confirmDrop, setConfirmDrop] = useState(false);
  const { profile } = useProfile(); // "הפרופיל שלי": the cover's "מאת …" and the reading level
  const [pageCount, setPageCount] = useState<StorySettings['pageCount']>(() => defaultPageCount()); // 3 when only a first small book fits
  const [story, setStory] = useState<Story | null>(initialStory ?? null);
  const [progress, setProgress] = useState<string | null>(null);
  /** Book steps done for the loader's tube: write the words (1), every page (1 each), the first voice pages (1). */
  const [bookSteps, setBookSteps] = useState(0);
  /** 🧩 The hero's puzzle, played while the book is made. */
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false); // read by create() long after it started
  /** The book is made and saved, but the child still plays: it opens when they tap "ready". */
  const [bookReady, setBookReady] = useState(false);
  const openReadyBook = useRef<(() => void) | null>(null);
  const play = (on: boolean) => {
    playingRef.current = on;
    setPlaying(on);
  };
  // The phone's back button opens a book that is ready; leaving the screen lets create() finish.
  useEffect(() => {
    const open = () => openReadyBook.current?.();
    const off = subscribeBlockedBack(open);
    return () => {
      off();
      open();
    };
  }, []);
  const [notice, setNotice] = useState<string | null>(null);
  /** Credits missing for the chosen book (shown with a "ask for more" button next to the create button). */
  const [missing, setMissing] = useState<number | null>(null);

  const canCreate = arena !== 'custom' || customArena.trim().length > 0;
  const readAloud = useAppConfig().features.readAloud;

  const create = async (resume?: PendingBook) => {
    setNotice(null);
    setMissing(null);
    const bookFriend = resume ? (resume.friendId ? (loadHeroes().find((h) => h.id === resume.friendId) ?? null) : null) : friend;
    const total = resume ? resume.plan.pages.length : pageCount;
    const missing = creditsMissing(total - (resume?.pages.length ?? 0)); // one picture per page still to draw
    if (missing > 0) {
      setMissing(missing);
      return;
    }
    setMaking({ friend: bookFriend, pages: total });
    setProgress('');
    setBookSteps(0);
    play(false);
    // The phone's back button can't leave the book half made (in the Play app it would close the app).
    const release = holdScreen();
    let jobId = resume?.jobId ?? '';
    if (jobId) markRunning(jobId);
    // "הקרא לי" starts at once in the new book: its voice is recorded together with the pictures.
    let drawing = true;
    let bookOpen = false; // then the book's own queue (StoryBook) records what is still missing
    const voice = { done: 0, needed: 0, openBook: () => {} };
    const voiceReady = new Promise<void>((resolve) => (voice.openBook = resolve));
    const voiceProgress = () => setProgress(t('story.voiceProgress', { done: Math.min(voice.done, voice.needed), needed: voice.needed }));
    try {
      const result = await generateStory(
        hero,
        { arena, customArena: arena === 'custom' ? customArena.trim() : undefined, villain: villain.trim() || undefined, plot: plot.trim() || undefined, tone, pageCount },
        {
          friend: bookFriend,
          lang,
          resume,
          author: profile.name,
          reader: storyReader(profile),
          // Kept on this device after the words and after every page: a book cut off half way goes on later.
          onCheckpoint: (book) => {
            if (!jobId) markRunning((jobId = book.jobId));
            savePendingBook(book);
          },
          onProgress: (done, total) => {
            setProgress(t('story.drawProgress', { done, total }));
            setBookSteps(1 + done);
          },
          onText: ({ title, pages }) => {
            setBookSteps((done) => Math.max(done, 1));
            if (!readAloud || !liveSpeechAvailable()) return; // the device voice needs no recording
            const texts = bookSpeechTexts(title, pages, bookFriend ? twoNames(hero.name, bookFriend.name, resume?.lang ?? lang) : hero.name, resume?.lang ?? lang).map(speakableText);
            voice.needed = Math.min(VOICE_READY_BEFORE_OPEN, texts.length);
            void prefetchAllSpeech(texts, { tone: resume?.settings.tone ?? tone }, () => bookOpen, {
              gapMs: () => (drawing ? VOICE_GAP_WHILE_DRAWING_MS : 0),
              onPage: (done, _total, ok) => {
                voice.done = done;
                if (!drawing && done <= voice.needed) voiceProgress();
                // The first pages can be read → open the book. A page that failed even after its retries: the voice
                // service is out (e.g. its daily quota) – don't keep the child waiting either.
                if (done >= voice.needed || !ok) voice.openBook();
              },
            });
          },
        },
      );
      drawing = false;
      if (voice.done < voice.needed) {
        voiceProgress();
        await Promise.race([voiceReady, new Promise((r) => setTimeout(r, VOICE_MAX_WAIT_MS))]);
      }
      if (!saveStory(result)) setNotice(t('story.noRoom'));
      clearPendingBook(result.id); // the book is saved: nothing is left to go on with
      setPending(null);
      notifyStoryCreated(result, hero.name); // the owner's Telegram (real books only)
      trackStep('story-made');
      onSaved?.(result);
      if (playingRef.current) {
        // Never cut the puzzle off: the child opens the book (its voice goes on being recorded meanwhile).
        playSound('hoot');
        setBookReady(true);
        await new Promise<void>((resolve) => (openReadyBook.current = resolve));
      }
      setStory(result);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      // A picture that could not be drawn: an error, never a book of demo (emoji) pages. Failed pictures cost nothing.
      // The pages drawn so far stay on this device: "continue" goes on from the next page.
      if (isOutOfCredits(err)) setMissing(1);
      else setNotice(err instanceof PictureFailedError ? pictureFailMessage(err) : t('story.failed'));
      setPending(pendingBook());
    } finally {
      openReadyBook.current = null;
      setBookReady(false);
      play(false);
      if (jobId) markStopped(jobId);
      release();
      bookOpen = true;
      void refreshCredits();
      setProgress(null);
      setMaking(null);
    }
  };

  // A book of this hero that was cut off (the app was closed): it goes on by itself once, then by the button.
  useEffect(() => {
    if (initialStory || !pending || pending.heroId !== hero.id) return;
    const timer = setTimeout(() => takeAutoResume(pending.jobId) && void create(pending), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the screen opens
  }, []);

  const dropPending = () => {
    if (pending) clearPendingBook(pending.jobId);
    setPending(null);
    setConfirmDrop(false);
    setNotice(null);
  };

  const backButton = (
    <Button3D variant="white" onClick={onBack} className="self-start">
      <ArrowRight className="size-6 ltr:-scale-x-100" aria-hidden />
      {t('common.back')}
    </Button3D>
  );

  if (story) {
    return (
      <div className="flex flex-col gap-4">
        {notice && <p className="rounded-2xl bg-lab-orange/30 p-3 text-center font-bold">{notice}</p>}
        <StoryBook story={story} hero={hero} friend={story.friend ? friends.find((h) => h.id === story.friend?.heroId) : null} onNewStory={() => setStory(null)} onBack={onBack} />
      </div>
    );
  }

  const loader = (
    <AnimatePresence>
      {progress !== null && (
        <LabLoader
          emojis={making?.friend ? [hero.animals[0].emoji, making.friend.animals[0].emoji] : [hero.animals[0].emoji, hero.animals[1].emoji]}
          messages={loadingMessages(STORY_LOADING_MESSAGES, 'story', lang)}
          centerEmoji="📖"
          note={progress || undefined}
          expectedMs={BOOK_STEP_MS}
          steps={{ done: bookSteps, total: (making?.pages ?? pageCount) + 2 }}
          game={{
            playLabel: t('story.playPuzzle'),
            playing,
            onPlay: () => {
              playSound('pop');
              play(true);
            },
            board: <PuzzleBoard hero={hero} compact />,
            ready: bookReady,
            readyLabel: t('story.bookReady'),
            onOpen: () => openReadyBook.current?.(),
          }}
        />
      )}
    </AnimatePresence>
  );

  // A book still being made: it is finished first – no new book meanwhile.
  if (pending && !isRunning(pending.jobId)) {
    const owner = pending.heroId === hero.id ? hero : loadHeroes().find((h) => h.id === pending.heroId);
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-5">
        {backButton}
        <div className="card-comic lab-panel flex flex-col items-center gap-4 p-5 text-center sm:p-6">
          {owner === hero ? (
            <>
              <h2 className="font-display text-2xl font-black sm:text-3xl">{t('pending.bookTitle', { title: pending.plan.title })}</h2>
              {notice && <p className="rounded-2xl bg-lab-orange/30 p-3 font-bold">{notice}</p>}
              <p className="text-lg font-bold text-lab-ink/80">{t('pending.bookProgress', { done: pending.pages.length, total: pending.plan.pages.length })}</p>
              {missing !== null && <NoCreditsNotice missing={missing} onClose={() => setMissing(null)} />}
              <Button3D variant="green" size="lg" onClick={() => void create(pending)} className="w-full">
                <BookOpen className="size-6" aria-hidden />
                {t('pending.continue')}
                {pending.plan.pages.length > pending.pages.length && <CreditCost pictures={pending.plan.pages.length - pending.pages.length} />}
              </Button3D>
            </>
          ) : (
            <>
              <p className="text-lg font-bold">{t('pending.otherHero', { name: owner?.name ?? '' })}</p>
              {owner && onOpenPendingBook && (
                <Button3D variant="green" size="lg" onClick={() => onOpenPendingBook(owner)} className="w-full">
                  <BookOpen className="size-6" aria-hidden />
                  {t('pending.openOther', { name: owner.name })}
                </Button3D>
              )}
            </>
          )}
          <ConfirmBubble
            open={confirmDrop}
            question={t('pending.dropQuestion')}
            confirmLabel={t('pending.dropYes')}
            cancelLabel={t('common.cancel')}
            onConfirm={dropPending}
            onCancel={() => setConfirmDrop(false)}
            className="w-full max-w-sm"
          >
            <Button3D variant="white" onClick={() => setConfirmDrop(true)} className="w-full">
              {t('pending.drop')}
            </Button3D>
          </ConfirmBubble>
        </div>
        {loader}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      {backButton}
      <div className="card-comic lab-panel flex flex-col gap-7 p-4 sm:p-6">
        <h2 className="font-display text-center text-3xl font-black sm:text-4xl">
          {t('story.newAbout', { name: hero.name })}
          {friend && t('story.andFriend', { name: friend.name })}
        </h2>
        {notice && <p className="rounded-2xl bg-lab-orange/30 p-3 text-center font-bold">{notice}</p>}

        <Question title={t('story.where')}>
          <div className="shine-wave grid grid-cols-3 gap-2 sm:gap-3">
            {ARENAS.map((a) => (
              <BigChoice key={a.id} selected={arena === a.id} onClick={() => setArena(a.id)} emoji={a.emoji} label={arenaLabel(a, lang)} />
            ))}
            <BigChoice selected={arena === 'custom'} onClick={() => setArena('custom')} emoji={CUSTOM_ARENA.emoji} label={t('story.otherPlace')} />
          </div>
          {arena === 'custom' && (
            <input
              className="input-kid"
              placeholder={t('story.otherPlaceHint')}
              value={customArena}
              maxLength={40}
              onChange={(e) => setCustomArena(e.target.value)}
              aria-label={t('story.otherPlace')}
              autoFocus
            />
          )}
        </Question>

        <Question title={t('story.kind')}>
          <div className="shine-wave grid grid-cols-3 gap-2 sm:gap-3">
            {STORY_TONES.map((option) => (
              <BigChoice key={option.id} selected={tone === option.id} onClick={() => setTone(option.id)} emoji={option.emoji} label={toneLabel(option.id, lang)} />
            ))}
          </div>
        </Question>

        <Question title={t('story.length')}>
          <div className="shine-wave flex justify-center gap-3">
            {PAGE_COUNTS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={pageCount === n}
                onClick={() => setPageCount(n)}
                className={`flex size-16 flex-col items-center justify-center rounded-2xl border-[3px] text-2xl font-black ${
                  pageCount === n ? 'border-lab-ink bg-lab-yellow shadow-pop-sm' : 'tile-soft border-lab-purple/25'
                }`}
              >
                {n}
                <span className="text-xs font-bold">{t('story.pages')}</span>
              </button>
            ))}
          </div>
        </Question>

        {friends.length > 0 && (
          <FoldPick
            addLabel={t('story.addFriend')}
            title={t('story.whoJoins')}
            items={friends.map((f) => ({ id: f.id, label: f.name, imageUrl: f.imageUrl }))}
            selectedId={friendId}
            onSelect={setFriendId}
            columns="grid-cols-3 sm:grid-cols-4"
          />
        )}

        <FoldPick
          addLabel={t('story.addVillain')}
          title={t('story.whoMesses')}
          items={VILLAIN_ITEMS.map((item) => {
            const shown = villainName(item.id, lang);
            return { ...item, label: shown.slice(0, shown.lastIndexOf(' ')) };
          })}
          selectedId={villain && !customVillain ? villain : null}
          chosen={customVillain ? { id: 'custom', label: villain, emoji: '✏️' } : undefined}
          onSelect={(id) => {
            setVillain(id ?? '');
            setEditingVillain(false);
          }}
          columns="grid-cols-3"
          open={villainOpen}
          onOpenChange={(next) => {
            setVillainOpen(next);
            if (!next) setEditingVillain(false);
          }}
          extraTile={
            <PickTile
              item={{ id: 'custom', label: customVillain ? villain : t('story.otherVillain'), emoji: '✏️' }}
              selected={customVillain}
              onClick={() => {
                setVillainDraft(customVillain ? villain : '');
                setEditingVillain(true);
              }}
            />
          }
          below={
            editingVillain && (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  setVillain(villainDraft.trim());
                  setEditingVillain(false);
                  setVillainOpen(false);
                }}
              >
                <input
                  className="input-kid"
                  placeholder={t('story.villainHint')}
                  value={villainDraft}
                  maxLength={40}
                  onChange={(e) => setVillainDraft(e.target.value)}
                  aria-label={t('story.otherVillain')}
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={!villainDraft.trim()}
                  aria-label={t('story.saveVillain')}
                  className="btn-3d flex size-12 shrink-0 items-center justify-center bg-lab-green p-0 text-white"
                >
                  <Check className="size-7" strokeWidth={3} aria-hidden />
                </button>
              </form>
            )
          }
        />

        <IdeaNote value={plot} onChange={setPlot} />
      </div>

      {missing !== null && <NoCreditsNotice missing={missing} onClose={() => setMissing(null)} />}

      {/* NOT sticky on purpose: the button waits at the very end of the form, so a child scrolls past every choice
          before creating the book (no tapping "create" before the story is set up). */}
      <div className="mt-2 pb-[env(safe-area-inset-bottom)]">
        <Button3D variant="pink" size="lg" onClick={() => void create()} disabled={!canCreate} className="w-full">
          <BookOpen className="size-6" aria-hidden />
          {t('story.create')}
          <CreditCost pictures={pageCount} />
        </Button3D>
      </div>

      {loader}
    </div>
  );
}

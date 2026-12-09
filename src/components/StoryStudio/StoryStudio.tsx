import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen, Check } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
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
import { bookSpeechTexts, generateStory, twoNames } from '../../services/storyService';
import type { Hero, Story, StoryArenaId, StorySettings, StoryTone } from '../../types/hero';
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

/** Story builder: three quick picture questions → a picture book with page turns. */
export function StoryStudio({ hero, initialStory, onBack, onSaved }: StoryStudioProps) {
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
  const [pageCount, setPageCount] = useState<StorySettings['pageCount']>(() => defaultPageCount()); // 3 when only a first small book fits
  const [story, setStory] = useState<Story | null>(initialStory ?? null);
  const [progress, setProgress] = useState<string | null>(null);
  /** Book steps done for the loader's tube: write the words (1), every page (1 each), the first voice pages (1). */
  const [bookSteps, setBookSteps] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  /** Credits missing for the chosen book (shown with a "ask for more" button next to the create button). */
  const [missing, setMissing] = useState<number | null>(null);

  const canCreate = arena !== 'custom' || customArena.trim().length > 0;
  const readAloud = useAppConfig().features.readAloud;

  const create = async () => {
    setNotice(null);
    setMissing(null);
    const missing = creditsMissing(pageCount); // one picture per page
    if (missing > 0) {
      setMissing(missing);
      return;
    }
    setProgress('');
    setBookSteps(0);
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
          friend,
          lang,
          onProgress: (done, total) => {
            setProgress(t('story.drawProgress', { done, total }));
            setBookSteps(1 + done);
          },
          onText: ({ title, pages }) => {
            setBookSteps(1);
            if (!readAloud || !liveSpeechAvailable()) return; // the device voice needs no recording
            const texts = bookSpeechTexts(title, pages, friend ? twoNames(hero.name, friend.name, lang) : hero.name, lang).map(speakableText);
            voice.needed = Math.min(VOICE_READY_BEFORE_OPEN, texts.length);
            void prefetchAllSpeech(texts, { tone }, () => bookOpen, {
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
      notifyStoryCreated(result, hero.name); // the owner's Telegram (real books only)
      trackStep('story-made');
      onSaved?.(result);
      setStory(result);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      // A picture that could not be drawn: an error, never a book of demo (emoji) pages. Failed pictures cost nothing.
      if (isOutOfCredits(err)) setMissing(1);
      else setNotice(err instanceof PictureFailedError ? pictureFailMessage(err) : t('story.failed'));
    } finally {
      bookOpen = true;
      void refreshCredits();
      setProgress(null);
    }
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
        <Button3D variant="pink" size="lg" onClick={create} disabled={!canCreate} className="w-full">
          <BookOpen className="size-6" aria-hidden />
          {t('story.create')}
          <CreditCost pictures={pageCount} />
        </Button3D>
      </div>

      <AnimatePresence>
        {progress !== null && (
          <LabLoader
            emojis={friend ? [hero.animals[0].emoji, friend.animals[0].emoji] : [hero.animals[0].emoji, hero.animals[1].emoji]}
            messages={loadingMessages(STORY_LOADING_MESSAGES, 'story', lang)}
            centerEmoji="📖"
            note={progress || undefined}
            expectedMs={BOOK_STEP_MS}
            steps={{ done: bookSteps, total: pageCount + 2 }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

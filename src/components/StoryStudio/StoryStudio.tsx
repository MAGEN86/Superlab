import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ARENAS, CUSTOM_ARENA, PAGE_COUNTS, STORY_LOADING_MESSAGES, STORY_TONES, VILLAIN_IDEAS } from '../../data/adventureOptions';
import { creditsMissing, refreshCredits } from '../../services/appConfig';
import { loadHeroes, saveStory } from '../../services/storage';
import { generateStory } from '../../services/storyService';
import type { Hero, Story, StoryArenaId, StorySettings, StoryTone } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { CreditCost, NoCreditsNotice } from '../ui/CreditCost';
import { LabLoader } from '../ui/LabLoader';
import { StoryBook } from './StoryBook';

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
        selected ? 'border-lab-ink bg-lab-purple text-white ring-4 ring-lab-yellow' : 'border-lab-ink/20 bg-white hover:border-lab-ink/50'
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

/** Story builder: three quick picture questions → a picture book with page turns. */
export function StoryStudio({ hero, initialStory, onBack, onSaved }: StoryStudioProps) {
  const [arena, setArena] = useState<StoryArenaId>('future-city');
  const [customArena, setCustomArena] = useState('');
  const [villain, setVillain] = useState('');
  const [showVillain, setShowVillain] = useState(false);
  const [plot, setPlot] = useState('');
  const [showPlot, setShowPlot] = useState(false);
  const [tone, setTone] = useState<StoryTone>('funny');
  /** Other heroes from the gallery who can join the story. */
  const [friends] = useState<Hero[]>(() => loadHeroes().filter((h) => h.id !== hero.id));
  const [friendId, setFriendId] = useState<string | null>(null);
  const [showFriends, setShowFriends] = useState(false);
  const friend = friends.find((h) => h.id === friendId) ?? null;
  const [pageCount, setPageCount] = useState<StorySettings['pageCount']>(5);
  const [story, setStory] = useState<Story | null>(initialStory ?? null);
  const [progress, setProgress] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Credits missing for the chosen book (shown with a "ask for more" button next to the create button). */
  const [missing, setMissing] = useState<number | null>(null);

  const canCreate = arena !== 'custom' || customArena.trim().length > 0;

  const create = async () => {
    setNotice(null);
    setMissing(null);
    const missing = creditsMissing(pageCount); // one picture per page
    if (missing > 0) {
      setMissing(missing);
      return;
    }
    setProgress('');
    try {
      const result = await generateStory(
        hero,
        { arena, customArena: arena === 'custom' ? customArena.trim() : undefined, villain: villain.trim() || undefined, plot: plot.trim() || undefined, tone, pageCount },
        { friend, onProgress: (done, total) => setProgress(`🖍️ איור ${done} מתוך ${total}`) },
      );
      if (!saveStory(result)) setNotice('😬 אין מקום לשמור את הסיפור, אבל אפשר לקרוא אותו עכשיו.');
      onSaved?.(result);
      setStory(result);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setNotice('😅 אופס! הסיפור התבלבל. נסו שוב.');
    } finally {
      void refreshCredits();
      setProgress(null);
    }
  };

  const backButton = (
    <Button3D variant="white" onClick={onBack} className="self-start">
      <ArrowRight className="size-6" aria-hidden />
      חזרה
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
      <div className="card-comic flex flex-col gap-7 p-4 sm:p-6">
        <h2 className="font-display text-center text-3xl font-black sm:text-4xl">
          📖 סיפור חדש על {hero.name}
          {friend && ` ו${friend.name} 🤝`}
        </h2>
        {notice && <p className="rounded-2xl bg-lab-orange/30 p-3 text-center font-bold">{notice}</p>}

        <Question title="🌍 איפה זה קורה?">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3">
            {ARENAS.map((a) => (
              <BigChoice key={a.id} selected={arena === a.id} onClick={() => setArena(a.id)} emoji={a.emoji} label={a.labelHe} />
            ))}
            <BigChoice selected={arena === 'custom'} onClick={() => setArena('custom')} emoji={CUSTOM_ARENA.emoji} label="מקום אחר" />
          </div>
          {arena === 'custom' && (
            <input
              className="input-kid"
              placeholder="למשל: ארץ הממתקים, בית ספר של קוסמים..."
              value={customArena}
              maxLength={40}
              onChange={(e) => setCustomArena(e.target.value)}
              aria-label="מקום אחר"
              autoFocus
            />
          )}
        </Question>

        <Question title="🎭 איזה סיפור?">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {STORY_TONES.map((t) => (
              <BigChoice key={t.id} selected={tone === t.id} onClick={() => setTone(t.id)} emoji={t.emoji} label={t.labelHe} />
            ))}
          </div>
        </Question>

        <Question title="📄 כמה ארוך?">
          <div className="flex justify-center gap-3">
            {PAGE_COUNTS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={pageCount === n}
                onClick={() => setPageCount(n)}
                className={`flex size-16 flex-col items-center justify-center rounded-2xl border-[3px] text-2xl font-black ${
                  pageCount === n ? 'border-lab-ink bg-lab-yellow shadow-pop-sm' : 'border-lab-ink/20 bg-white'
                }`}
              >
                {n}
                <span className="text-xs font-bold">עמודים</span>
              </button>
            ))}
          </div>
        </Question>

        {friends.length > 0 &&
          (showFriends ? (
            <Question title="🤝 מי מצטרף להרפתקה?">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3">
                {friends.map((f) => (
                  <motion.button
                    key={f.id}
                    type="button"
                    aria-pressed={friendId === f.id}
                    onClick={() => setFriendId(friendId === f.id ? null : f.id)}
                    whileTap={{ scale: 0.95 }}
                    className={`flex flex-col items-center gap-1 rounded-2xl border-[3px] p-2 text-center text-sm font-bold sm:text-base ${
                      friendId === f.id ? 'border-lab-ink bg-lab-purple text-white ring-4 ring-lab-yellow' : 'border-lab-ink/20 bg-white hover:border-lab-ink/50'
                    }`}
                  >
                    <img src={f.imageUrl} alt="" className="aspect-square w-full rounded-xl object-cover" />
                    <span className="line-clamp-1">{f.name}</span>
                  </motion.button>
                ))}
              </div>
              <p className="text-center text-sm text-lab-ink/60">
                {friend ? `✨ ${hero.name} ו${friend.name} יהיו יחד בכל עמוד! (נגיעה נוספת מבטלת)` : 'בוחרים גיבור מהגלריה, והוא יופיע בכל עמוד בספר'}
              </p>
            </Question>
          ) : (
            <button type="button" onClick={() => setShowFriends(true)} className="mx-auto min-h-[48px] text-lg font-bold text-lab-purple underline">
              🤝 להביא חבר לסיפור? (לא חובה)
            </button>
          ))}

        {showVillain ? (
          <Question title="😜 מי עושה בלגן?">
            <input
              className="input-kid"
              placeholder="נבל או אתגר (לא חובה)"
              value={villain}
              maxLength={40}
              onChange={(e) => setVillain(e.target.value)}
              aria-label="נבל או אתגר"
              autoFocus
            />
            <div className="flex flex-wrap justify-center gap-2">
              {VILLAIN_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setVillain(idea)}
                  className="min-h-[48px] rounded-full border-2 border-lab-ink/30 bg-lab-cream px-4 text-base font-bold hover:bg-lab-yellow"
                >
                  {idea}
                </button>
              ))}
            </div>
          </Question>
        ) : (
          <button type="button" onClick={() => setShowVillain(true)} className="mx-auto min-h-[48px] text-lg font-bold text-lab-purple underline">
            😜 להוסיף נבל? (לא חובה)
          </button>
        )}

        {showPlot ? (
          <Question title="✍️ מה קורה בסיפור?">
            <textarea
              className="input-kid min-h-28 py-3 leading-relaxed"
              placeholder="למשל: הגיבור מוצא ביצה זוהרת ביער ועוזר לה לבקוע… (לא חובה)"
              value={plot}
              maxLength={300}
              onChange={(e) => setPlot(e.target.value)}
              aria-label="מה קורה בסיפור"
              autoFocus
            />
            <p className="text-center text-sm text-lab-ink/60">הסיפור ייכתב לפי הרעיון שלכם ✨ ({plot.length}/300)</p>
          </Question>
        ) : (
          <button type="button" onClick={() => setShowPlot(true)} className="mx-auto min-h-[48px] text-lg font-bold text-lab-purple underline">
            ✍️ לספר מה קורה בסיפור? (לא חובה)
          </button>
        )}
      </div>

      {missing !== null && <NoCreditsNotice missing={missing} onClose={() => setMissing(null)} />}

      {/* Sticky: always reachable on phones without scrolling to the end of the form. */}
      <div className="sticky bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 rounded-3xl bg-lab-night/75 p-2 shadow-soft backdrop-blur">
        <Button3D variant="pink" size="lg" onClick={create} disabled={!canCreate} className="w-full">
          <BookOpen className="size-6" aria-hidden />
          צרו את הספר! 📖
          <CreditCost pictures={pageCount} />
        </Button3D>
      </div>

      <AnimatePresence>
        {progress !== null && (
          <LabLoader
            emojis={friend ? [hero.animals[0].emoji, friend.animals[0].emoji] : [hero.animals[0].emoji, hero.animals[1].emoji]}
            messages={STORY_LOADING_MESSAGES}
            centerEmoji="📖"
            note={progress || undefined}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

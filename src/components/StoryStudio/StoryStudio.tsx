import { AnimatePresence } from 'framer-motion';
import { ArrowRight, BookOpen } from 'lucide-react';
import { useState } from 'react';
import { ARENAS, CUSTOM_ARENA, PAGE_COUNTS, STORY_LOADING_MESSAGES, STORY_TONES, VILLAIN_IDEAS } from '../../data/adventureOptions';
import { saveStory } from '../../services/storage';
import { generateStory } from '../../services/storyService';
import type { Hero, Story, StoryArenaId, StorySettings, StoryTone } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { Chip } from '../ui/Chip';
import { LabLoader } from '../ui/LabLoader';
import { Section } from '../ui/Section';
import { StoryBook } from './StoryBook';

interface StoryStudioProps {
  hero: Hero;
  /** Open an already saved story directly in the book view. */
  initialStory?: Story;
  onBack: () => void;
  /** Called after a new story was generated and saved. */
  onSaved?: (story: Story) => void;
}

/** Track A – illustrated story: pick arena, villain, tone and length → digital book with TTS. */
export function StoryStudio({ hero, initialStory, onBack, onSaved }: StoryStudioProps) {
  const [arena, setArena] = useState<StoryArenaId>('future-city');
  const [customArena, setCustomArena] = useState('');
  const [villain, setVillain] = useState('');
  const [tone, setTone] = useState<StoryTone>('funny');
  const [pageCount, setPageCount] = useState<StorySettings['pageCount']>(4);
  const [story, setStory] = useState<Story | null>(initialStory ?? null);
  const [progress, setProgress] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canCreate = arena !== 'custom' || customArena.trim().length > 0;

  const create = async () => {
    setNotice(null);
    setProgress('');
    try {
      const result = await generateStory(
        hero,
        { arena, customArena: arena === 'custom' ? customArena.trim() : undefined, villain: villain.trim() || undefined, tone, pageCount },
        { onProgress: (done, total) => setProgress(`🖍️ איור ${done} מתוך ${total}`) },
      );
      if (!saveStory(result)) setNotice('😬 אין מקום לשמור את הסיפור, אבל אפשר לקרוא אותו עכשיו.');
      onSaved?.(result);
      setStory(result);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setNotice('😅 אופס! הסיפור התבלבל. נסו שוב.');
    } finally {
      setProgress(null);
    }
  };

  if (story) {
    return (
      <div className="flex flex-col gap-4">
        <Button3D variant="white" onClick={onBack} className="self-start">
          <ArrowRight className="size-6" aria-hidden />
          חזרה להרפתקאות
        </Button3D>
        {notice && <p className="rounded-2xl bg-lab-orange/30 p-3 text-center font-bold">{notice}</p>}
        <StoryBook story={story} heroName={hero.name} onNewStory={() => setStory(null)} onBack={onBack} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl font-black">📖 סיפור מאויר של {hero.name}</h2>
        <Button3D variant="white" onClick={onBack}>
          <ArrowRight className="size-6" aria-hidden />
          חזרה
        </Button3D>
      </div>

      {notice && <p className="rounded-2xl bg-lab-orange/30 p-3 text-center font-bold">{notice}</p>}

      <Section emoji="🌍" title="איפה מתרחש הסיפור?">
        <div className="flex flex-wrap gap-3">
          {ARENAS.map((a) => (
            <Chip key={a.id} emoji={a.emoji} label={a.labelHe} selected={arena === a.id} onToggle={() => setArena(a.id)} />
          ))}
          <Chip emoji={CUSTOM_ARENA.emoji} label="מקום אחר" selected={arena === 'custom'} onToggle={() => setArena('custom')} />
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
      </Section>

      <Section emoji="😜" title="נבל או אתגר" hint="לא חובה">
        <input
          className="input-kid"
          placeholder="מי עושה בלגן בסיפור?"
          value={villain}
          maxLength={40}
          onChange={(e) => setVillain(e.target.value)}
          aria-label="נבל או אתגר"
        />
        <div className="flex flex-wrap gap-2">
          {VILLAIN_IDEAS.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => setVillain(idea)}
              className="min-h-[48px] rounded-full border-2 border-lab-ink/40 bg-lab-cream px-4 text-base font-bold hover:bg-lab-yellow"
            >
              {idea}
            </button>
          ))}
        </div>
      </Section>

      <Section emoji="🎭" title="איזה סוג סיפור?">
        <div className="flex flex-wrap gap-3">
          {STORY_TONES.map((t) => (
            <Chip key={t.id} emoji={t.emoji} label={t.labelHe} selected={tone === t.id} onToggle={() => setTone(t.id)} />
          ))}
        </div>
      </Section>

      <Section emoji="📄" title="כמה עמודים?">
        <div className="flex flex-wrap gap-3">
          {PAGE_COUNTS.map((n) => (
            <Chip key={n} emoji="📄" label={`${n} עמודים`} selected={pageCount === n} onToggle={() => setPageCount(n)} />
          ))}
        </div>
      </Section>

      <Button3D variant="pink" size="lg" onClick={create} disabled={!canCreate} className="w-full">
        <BookOpen className="size-7" aria-hidden />
        צרו את הסיפור! 📖
      </Button3D>

      <AnimatePresence>
        {progress !== null && (
          <LabLoader
            emojis={[hero.animals[0].emoji, hero.animals[1].emoji]}
            messages={STORY_LOADING_MESSAGES}
            centerEmoji="📖"
            note={progress || undefined}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

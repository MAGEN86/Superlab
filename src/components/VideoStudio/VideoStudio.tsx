import { AnimatePresence } from 'framer-motion';
import { ArrowRight, Clapperboard, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { VIDEO_ACTIONS, VIDEO_LOADING_MESSAGES, VIDEO_MOODS } from '../../data/adventureOptions';
import { generateVideo } from '../../services/videoService';
import type { Hero, VideoActionId, VideoClip, VideoMood } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { Chip } from '../ui/Chip';
import { LabLoader } from '../ui/LabLoader';
import { Section } from '../ui/Section';
import { FallbackMovie } from './FallbackMovie';

interface VideoStudioProps {
  hero: Hero;
  onBack: () => void;
}

/** Track B – short video: pick an action + mood → Image-to-Video API, or the animated fallback movie. */
export function VideoStudio({ hero, onBack }: VideoStudioProps) {
  const [action, setAction] = useState<VideoActionId>('fly');
  const [customAction, setCustomAction] = useState('');
  const [mood, setMood] = useState<VideoMood>('epic');
  const [clip, setClip] = useState<VideoClip | null>(null);
  const [loadingNote, setLoadingNote] = useState<string | null>(null);
  const [playId, setPlayId] = useState(0);

  // Free the downloaded video blob when it is replaced or the studio closes.
  useEffect(() => {
    const url = clip?.videoUrl;
    return () => {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    };
  }, [clip?.videoUrl]);

  const canCreate = action !== 'custom' || customAction.trim().length > 0;

  const create = async () => {
    setLoadingNote('');
    try {
      const result = await generateVideo(
        hero,
        { action, customAction: action === 'custom' ? customAction.trim() : undefined, mood },
        { onProgress: (message) => setLoadingNote(message) },
      );
      setClip(result);
      setPlayId((n) => n + 1);
    } finally {
      setLoadingNote(null);
    }
  };

  if (clip) {
    return (
      <div className="mx-auto flex max-w-4xl flex-col gap-4">
        <h2 className="font-display text-center text-3xl font-black">🎬 הסרטון של {hero.name}</h2>
        {clip.videoUrl ? (
          <video
            src={clip.videoUrl}
            controls
            autoPlay
            playsInline
            className="aspect-video w-full rounded-3xl border-[3px] border-lab-ink bg-black shadow-soft"
          />
        ) : (
          <FallbackMovie key={playId} hero={hero} clip={clip} />
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {!clip.videoUrl && (
            <Button3D variant="yellow" onClick={() => setPlayId((n) => n + 1)}>
              <RotateCcw className="size-6" aria-hidden />
              שוב! 🔁
            </Button3D>
          )}
          <Button3D variant="pink" onClick={() => setClip(null)}>
            🎬 סרטון חדש
          </Button3D>
          <Button3D variant="white" onClick={onBack}>
            🗺️ חזרה להרפתקאות
          </Button3D>
        </div>
        {clip.isFallback && <p className="text-center text-sm text-lab-ink/50">🎭 סרטון אנימציה מהיר (בלי Video API)</p>}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl font-black">🎬 סרטון קצר של {hero.name}</h2>
        <Button3D variant="white" onClick={onBack}>
          <ArrowRight className="size-6" aria-hidden />
          חזרה
        </Button3D>
      </div>

      <Section emoji="🏃" title="מה הגיבור עושה?">
        <div className="flex flex-wrap gap-3">
          {VIDEO_ACTIONS.map((a) => (
            <Chip key={a.id} emoji={a.emoji} label={a.labelHe} selected={action === a.id} onToggle={() => setAction(a.id)} />
          ))}
          <Chip emoji="✏️" label="משהו אחר" selected={action === 'custom'} onToggle={() => setAction('custom')} />
        </div>
        {action === 'custom' && (
          <input
            className="input-kid"
            placeholder="למשל: אוכל פיצה ענקית, קופץ על טרמפולינה..."
            value={customAction}
            maxLength={40}
            onChange={(e) => setCustomAction(e.target.value)}
            aria-label="מה הגיבור עושה"
            autoFocus
          />
        )}
      </Section>

      <Section emoji="🎨" title="איזו אווירה?">
        <div className="flex flex-wrap gap-3">
          {VIDEO_MOODS.map((m) => (
            <Chip key={m.id} emoji={m.emoji} label={m.labelHe} selected={mood === m.id} onToggle={() => setMood(m.id)} />
          ))}
        </div>
      </Section>

      <Button3D variant="pink" size="lg" onClick={create} disabled={!canCreate} className="w-full">
        <Clapperboard className="size-7" aria-hidden />
        צלמו סרטון! 🎬
      </Button3D>

      <AnimatePresence>
        {loadingNote !== null && (
          <LabLoader
            emojis={[hero.animals[0].emoji, hero.animals[1].emoji]}
            messages={VIDEO_LOADING_MESSAGES}
            centerEmoji="🎬"
            note={loadingNote || undefined}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { Pencil, RefreshCw } from 'lucide-react';
import { OUTFIT, POWERS } from '../../data/options';
import { useAppConfig, useCredits } from '../../hooks/useAppConfig';
import { FIRST_BOOK_PAGES, markStoryInviteSeen, storyInviteDue } from '../../services/storyNudge';
import { downloadHeroImage } from '../../services/download';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { CreditCost } from '../ui/CreditCost';
import { priceOf } from '../../services/appConfig';
import { playSound } from '../../services/sound';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Confetti } from '../ui/Confetti';
import { DownloadButton } from '../ui/DownloadButton';
import { ReportButton } from '../ui/ReportButton';
import { ShareButton } from '../ui/ShareButton';
import { heroSharePack } from '../../services/share';
import { HoloCard } from './HoloCard';
import { StarRating } from '../ui/StarRating';
import { useLang, useT } from '../../hooks/useLang';
import { animalName, heroItemName, personalityText } from '../../i18n/options';

export type HeroActivity = 'story' | 'color' | 'puzzle' | 'maze';

interface HeroCardProps {
  hero: Hero;
  onActivity: (activity: HeroActivity) => void;
  /** 'replace' = new picture instead of the old one, 'copy' = keep the old hero and add a new one. */
  onRegenerate: (mode: KeepMode) => void;
  onEdit: (mode: KeepMode) => void;
  /** Local development only: replay the new-hero intro movie on this hero (no AI, no cost). */
  onPreviewIntro?: () => void;
}

export type KeepMode = 'replace' | 'copy';

const emojiOf = (label: string, list: readonly { labelHe: string; emoji: string }[], fallback: string) =>
  list.find((o) => o.labelHe === label)?.emoji ?? fallback;

const ACTIVITIES: readonly { id: HeroActivity; emoji: string; cls: string }[] = [
  { id: 'story', emoji: '📖', cls: 'bg-lab-pink text-white' },
  { id: 'color', emoji: '🖍️', cls: 'bg-lab-yellow' },
  { id: 'puzzle', emoji: '🧩', cls: 'bg-lab-sky' },
  { id: 'maze', emoji: '🌀', cls: 'bg-lab-green text-white' },
];

/**
 * Hero reveal: the Hebrew name on top (never over the picture), a huge picture, then what to do next.
 * Heroes are saved automatically.
 */
export function HeroCard({ hero, onActivity, onRegenerate, onEdit, onPreviewIntro }: HeroCardProps) {
  const t = useT();
  const lang = useLang();
  const { features } = useAppConfig();
  const activities = ACTIVITIES.filter((a) => (a.id === 'story' ? features.story : a.id === 'color' ? features.coloring : true));
  const reduceMotion = useReducedMotion();
  const [ask, setAsk] = useState<'redraw' | 'edit' | null>(null);
  const [a, b] = hero.animals;
  // 📖 פרופסור ינשופי invites a new user to a first book – once ever (credits may arrive a moment after the card).
  const credits = useCredits();
  const [invite, setInvite] = useState<'no' | 'open' | 'closed'>('no');
  if (invite === 'no' && storyInviteDue(credits)) setInvite('open');
  useEffect(() => {
    if (invite === 'open') markStoryInviteSeen();
  }, [invite]);
  const showInvite = invite === 'open' && activities.some((act) => act.id === 'story');
  // Ta-da! A short fanfare when the card appears.
  useEffect(() => {
    playSound('fanfare');
  }, [hero.id]);
  const tags = [
    ...hero.powers.map((p) => ({ key: `p-${p}`, text: `${emojiOf(p, POWERS, '🌟')} ${heroItemName(p, 'power', lang)}`, cls: 'bg-lab-purple text-white' })),
    ...hero.outfit.map((o) => ({ key: `o-${o}`, text: `${emojiOf(o, OUTFIT, '🎁')} ${heroItemName(o, 'outfit', lang)}`, cls: 'bg-lab-sky' })),
  ];

  return (
    <article className="mx-auto flex max-w-6xl flex-col items-center gap-5">
      {/* Name banner – above the picture so it never hides the hero */}
      <motion.header
        initial={{ y: -30, opacity: 0, rotate: -4 }}
        animate={{ y: 0, opacity: 1, rotate: -1.5 }}
        transition={{ type: 'spring', stiffness: 300, damping: 18, delay: 0.15 }}
        className="flex flex-col items-center gap-1 text-center"
      >
        <h2 className="font-display rounded-3xl border-[3px] border-lab-ink bg-lab-yellow px-6 py-2 text-4xl font-black shadow-pop sm:text-5xl">
          {hero.name}
        </h2>
        <p className="text-lg font-bold text-lab-ink/70 sm:text-xl">
          {a.emoji} {animalName(a, lang)} <span aria-hidden>➕</span> {b.emoji} {animalName(b, lang)}
        </p>
      </motion.header>

      {/* The big picture */}
      <div className="relative mx-auto" style={{ width: 'min(100%, calc(100svh - 200px), 1000px)', minWidth: 'min(100%, 300px)' }}>
        <motion.div
          aria-hidden
          className="absolute -inset-2 rounded-[2.5rem] blur-lg sm:-inset-3"
          style={{ background: 'linear-gradient(135deg, #facc15, #ec4899, #7c3aed, #38bdf8, #22c55e)' }}
          animate={reduceMotion ? undefined : { opacity: [0.45, 0.85, 0.45], scale: [0.99, 1.02, 0.99] }}
          transition={{ duration: 3.5, ease: 'easeInOut', repeat: Infinity }}
        />
        {/* Card "flips in" like a newly pulled collectible card, then tilts with the pointer */}
        <motion.div
          initial={reduceMotion ? false : { rotateY: 180, scale: 0.6, opacity: 0 }}
          animate={{ rotateY: 0, scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 120, damping: 14 }}
          style={{ transformPerspective: 1200 }}
          className="relative"
        >
          <HoloCard hero={hero} />
        </motion.div>
        <Confetti />
      </div>

      {/* What next? */}
      <section className="flex w-full max-w-4xl flex-col gap-3" aria-label={t('card.whatNow')}>
        <h3 className="font-display text-center text-2xl font-black sm:text-3xl">{t('card.whatNowTitle', { name: hero.name })}</h3>
        <AnimatePresence>
          {showInvite && (
            <motion.div
              initial={{ y: 16, opacity: 0, scale: 0.92 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20, delay: reduceMotion ? 0 : 0.8 }}
              className="flex items-end gap-3"
              role="note"
            >
              <span className="shrink-0 text-5xl leading-none sm:text-7xl" aria-hidden>
                🦉
              </span>
              <div className="mb-2 flex flex-1 flex-col gap-3 rounded-3xl rounded-es-none border-[3px] border-lab-ink bg-white p-3 shadow-pop-sm sm:p-4">
                <p className="text-base font-bold sm:text-lg">
                  <span className="text-lab-purple">{t('guide.name')}: </span>
                  {t('card.storyInvite', { price: priceOf(FIRST_BOOK_PAGES) })}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button3D variant="pink" onClick={() => onActivity('story')} className="text-base sm:text-lg">
                    <span aria-hidden>📖</span> {t('card.storyInviteYes')}
                  </Button3D>
                  <button
                    type="button"
                    onClick={() => setInvite('closed')}
                    className="min-h-12 rounded-2xl px-3 text-base font-bold text-lab-ink/70 underline underline-offset-4"
                  >
                    {t('card.storyInviteLater')}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className={`grid gap-3 sm:gap-4 ${activities.length > 3 ? 'grid-cols-2 md:grid-cols-4' : activities.length > 2 ? 'grid-cols-3' : activities.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {activities.map((act, i) => (
            <motion.button
              key={act.id}
              type="button"
              onClick={() => onActivity(act.id)}
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              whileHover={{ y: -4, rotate: i === 0 ? 1.5 : -1.5 }}
              whileTap={{ scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 300, damping: 18, delay: reduceMotion ? 0 : 0.35 + i * 0.1 }}
              className={`flex min-h-[96px] flex-col items-center justify-center gap-1 rounded-3xl border-[3px] border-lab-ink p-2 text-center shadow-pop sm:min-h-[140px] ${act.cls} ${showInvite && act.id === 'story' ? 'ring-4 ring-lab-yellow ring-offset-2' : ''}`}
            >
              <span className="text-4xl leading-none sm:text-6xl" aria-hidden>
                {act.emoji}
              </span>
              <span className="font-display text-lg font-black sm:text-2xl">{t(`card.tile.${act.id}`)}</span>
              <span className="hidden text-sm font-bold opacity-80 sm:block">{t(`card.tile.${act.id}Hint`)}</span>
            </motion.button>
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <ShareButton label={t('card.share')} getPack={() => heroSharePack(hero)} variant="green" className="text-base" />
          <DownloadButton label={t('card.downloadPicture')} onDownload={() => downloadHeroImage(hero)} className="text-base" />
          <Button3D variant="white" onClick={() => setAsk('redraw')} className="text-base">
            <RefreshCw className="size-6" aria-hidden />
            {t('card.redraw')}
            <CreditCost pictures={1} />
          </Button3D>
          <Button3D variant="white" onClick={() => setAsk('edit')} className="text-base">
            <Pencil className="size-6" aria-hidden />
            {t('card.edit')}
          </Button3D>
          <ReportButton getReport={() => ({ what: 'hero', name: hero.name, image: hero.imageUrl })} />
          {onPreviewIntro && (
            // Developer tool – never on the published site, so not translated.
            <Button3D variant="white" onClick={onPreviewIntro} className="border-dashed text-base">
              🎬 פתיח (בדיקה מקומית)
            </Button3D>
          )}
        </div>
      </section>

      {/* About the hero */}
      <section className="card-comic grid w-full max-w-4xl gap-4 bg-gradient-to-br from-white via-lab-cream to-lab-yellow/30 p-4 sm:p-6 md:grid-cols-2" aria-label={t('card.about')}>
        <div className="flex flex-col gap-3">
          <h3 className="font-display text-2xl font-black">{t('card.meet', { name: hero.name })}</h3>
          <p className="text-lg leading-relaxed sm:text-xl">{hero.description}</p>
          <p className="w-fit rounded-2xl border-[3px] border-lab-pink bg-lab-pink/10 px-3 py-1 text-lg font-bold">
            {t('card.personality', { text: personalityText(hero.personality?.trim() ?? '', lang) || t('card.defaultPersonality') })}
          </p>
          {tags.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label={t('card.tags')}>
              {tags.map((tag) => (
                <li key={tag.key} className={`rounded-full px-3 py-1 text-base font-bold ${tag.cls}`}>
                  {tag.text}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex flex-col justify-center gap-2 rounded-2xl border-[3px] border-lab-ink/15 bg-white p-4">
          <StarRating emoji="💪" label={t('card.strength')} value={hero.stats.strength} />
          <StarRating emoji="⚡" label={t('card.speed')} value={hero.stats.speed} />
          <StarRating emoji="🧠" label={t('card.wisdom')} value={hero.stats.wisdom} />
          <StarRating emoji="😂" label={t('card.humor')} value={hero.stats.humor} />
        </div>
      </section>
      <AnimatePresence>
        {ask === 'redraw' && (
          <ConfirmDialog
            emoji="🎨"
            title={t('card.redrawTitle')}
            text={t('card.redrawText', { name: hero.name })}
            onCancel={() => setAsk(null)}
            options={[
              { label: t('card.redrawCopy'), variant: 'green', onClick: () => {
                  setAsk(null);
                  onRegenerate('copy');
                } },
              { label: t('card.redrawReplace'), variant: 'orange', onClick: () => {
                  setAsk(null);
                  onRegenerate('replace');
                } },
            ]}
          />
        )}
        {ask === 'edit' && (
          <ConfirmDialog
            emoji="✏️"
            title={t('card.editTitle')}
            text={t('card.editText', { name: hero.name })}
            onCancel={() => setAsk(null)}
            options={[
              { label: t('card.editCopy'), variant: 'green', onClick: () => {
                  setAsk(null);
                  onEdit('copy');
                } },
              { label: t('card.editReplace'), variant: 'orange', onClick: () => {
                  setAsk(null);
                  onEdit('replace');
                } },
            ]}
          />
        )}
      </AnimatePresence>
    </article>
  );
}

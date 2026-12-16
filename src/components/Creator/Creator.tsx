import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Rocket, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { visibleAnimals, visibleGear, visiblePersonality, visiblePowers, visibleWear } from '../../data/catalog';
import { GEAR, PERSONALITY_IDEAS, PICKER_STYLES, WEAR } from '../../data/options';
import { suggestHeroName } from '../../services/aiService';
import { MAX_HERO_NAME } from '../../services/mock/heroTexts';
import { playSound } from '../../services/sound';
import { trackStep, type FunnelStep } from '../../services/telemetry';
import type { ArtStyle, FusionLayout, HeroDraft } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { CreditCost } from '../ui/CreditCost';
import { LabGuide } from '../ui/LabGuide';
import { thirdHeroWarningDue } from '../../services/storyNudge';
import { SecretLabSign } from '../ui/SecretLab';
import { AnimalGrid, type AnimalSlots } from './AnimalGrid';
import { ColorPicker } from './ColorPicker';
import { MultiChipPicker } from './MultiChipPicker';
import type { MessageKey } from '../../i18n';
import { useLang, useT } from '../../hooks/useLang';
import { animalName, personalityName, styleHint, styleLabel } from '../../i18n/options';

interface CreatorProps {
  /** Pre-fill when coming back from the card to edit. */
  initial?: HeroDraft;
  onLaunch: (draft: HeroDraft) => void;
}

/** Each step: its title key and the guide's tips (texts in i18n). */
const STEPS = [
  { emoji: '🧬', title: 'step.animals', tips: ['tip.animals1', 'tip.animals2', 'tip.animals3'] },
  { emoji: '⚡', title: 'step.powers', tips: ['tip.powers1', 'tip.powers2'] },
  { emoji: '🦸', title: 'step.wear', tips: ['tip.wear1', 'tip.wear2'] },
  { emoji: '⚔️', title: 'step.gear', tips: ['tip.gear1', 'tip.gear2'] },
  { emoji: '😄', title: 'step.personality', tips: ['tip.personality1', 'tip.personality2'] },
  { emoji: '🏷️', title: 'step.name', tips: ['tip.name1', 'tip.name2'] },
] as const satisfies readonly { emoji: string; title: MessageKey; tips: readonly MessageKey[] }[];

/** Step-by-step hero builder: one simple question per screen, big next / back buttons. */
/** Personality traits a hero can have at once (kept short so the AI uses all of them). */
const MAX_TRAITS = 3;
/** Powers, things to wear, weapons & gadgets: up to 3 each (a clear, readable hero). */
const MAX_PICKS = 3;

export function Creator({ initial, onLaunch }: CreatorProps) {
  const t = useT();
  const lang = useLang();
  const [step, setStep] = useState(0);
  // Drop-off stats (admin page): which wizard step the child reached.
  useEffect(() => trackStep(`creator-${step + 1}` as FunnelStep), [step]);
  const [direction, setDirection] = useState(1);
  const [animals, setAnimals] = useState<AnimalSlots>(initial?.animals ?? [null, null]);
  const [fusionLayout, setFusionLayout] = useState<FusionLayout>(initial?.fusionLayout ?? 'top-bottom');
  const [artStyle, setArtStyle] = useState<ArtStyle>(initial?.artStyle ?? PICKER_STYLES[0].id); // a new hero starts as "גיבור על"
  const [name, setName] = useState(initial?.name ?? '');
  const [powers, setPowers] = useState<string[]>(initial?.powers ?? []);
  const [outfit, setOutfit] = useState<string[]>(initial?.outfit ?? []);
  // Wear and gear share one `outfit` list; free-text items typed on the weapons step are remembered here,
  // so each step shows only its own "משהו אחר" items.
  const [customGear, setCustomGear] = useState<string[]>([]);
  const wearLabels = WEAR.map((w) => w.labelHe);
  const gearLabels = GEAR.map((g) => g.labelHe);
  const customWear = outfit.filter((o) => !wearLabels.includes(o) && !gearLabels.includes(o) && !customGear.includes(o));
  const [colors, setColors] = useState<string[]>(initial?.colors ?? ['#ef4444', '#2563eb', '#facc15']);
  // Several traits are kept in the same `personality` text, joined with ", " (older heroes have just one).
  const [traits, setTraits] = useState<string[]>(() => (initial?.personality ?? '').split(', ').map((trait) => trait.trim()).filter(Boolean));
  const [traitDraft, setTraitDraft] = useState('');
  const customTraits = traits.filter((trait) => !PERSONALITY_IDEAS.includes(trait));
  const personality = traits.join(', ');
  const [nameAttempt, setNameAttempt] = useState(0);
  // The name the lab filled in or suggested last. While the box still shows it (the child didn't type their own),
  // the name step fills in a fresh one – the animals or powers may have changed since.
  const [labName, setLabName] = useState('');

  const [first, second] = animals;
  const ready = first !== null && second !== null;
  const isLast = step === STEPS.length - 1;
  // A new user with exactly enough credits for a first book (and no book yet): the first tip says this hero uses them up.
  const [bookWarning] = useState(() => thirdHeroWarningDue());
  const tips = useMemo(() => {
    const list = STEPS[step].tips.map((key) => t(key));
    return step === 0 && bookWarning ? [t('tip.bookWarning'), ...list.slice(1)] : list;
  }, [step, t, bookWarning]);

  const goTo = (next: number) => {
    if (next === STEPS.length - 1) fillName();
    playSound('whoosh');
    setDirection(next > step ? 1 : -1);
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const surpriseMe = () => {
    const pool = visibleAnimals();
    if (pool.length < 2) return;
    const i = Math.floor(Math.random() * pool.length);
    let j = Math.floor(Math.random() * (pool.length - 1));
    if (j >= i) j++;
    setAnimals([pool[i], pool[j]]);
    playSound('sparkle');
  };

  const buildDraft = (): HeroDraft | null =>
    ready
      ? {
          animals: [first, second],
          fusionLayout,
          artStyle,
          name: name.trim(),
          powers,
          outfit,
          colors,
          personality: personality.trim() || undefined,
        }
      : null;

  const suggest = () => {
    const draft = buildDraft();
    if (!draft) return;
    playSound('sparkle');
    const suggestion = suggestHeroName(draft, nameAttempt);
    setName(suggestion);
    setLabName(suggestion);
    setNameAttempt((n) => n + 1);
  };

  /** Reaching the name step: a name is already there (the child's own is never replaced); "הצע לי שם" gives another. */
  const fillName = () => {
    const current = name.trim();
    if (current && current !== labName) return;
    const draft = buildDraft();
    if (!draft) return;
    const suggestion = suggestHeroName(draft, 0);
    setName(suggestion);
    setLabName(suggestion);
    setNameAttempt(1);
  };

  const launch = () => {
    const draft = buildDraft();
    if (draft) {
      playSound('sparkle');
      onLaunch(draft);
    }
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-3 sm:gap-5">
      <SecretLabSign />
      {/* Progress: tap a done step to go back */}
      <ol className="flex items-center justify-center gap-1 sm:gap-4" aria-label={t('creator.steps')}>
        {STEPS.map((s, i) => {
          const done = i < step;
          const current = i === step;
          return (
            <li key={s.title} className="flex items-center gap-0.5 sm:gap-3">
              <button
                type="button"
                onClick={() => (done || (i > step && ready) ? goTo(i) : undefined)}
                disabled={!done && !(i > step && ready)}
                aria-current={current ? 'step' : undefined}
                aria-label={t('creator.stepLabel', { n: i + 1, title: t(s.title) })}
                className={`flex size-10 items-center justify-center rounded-full border-[3px] text-lg transition-all max-[359px]:size-9 max-[359px]:text-base sm:size-14 sm:text-2xl ${
                  current ? 'scale-110 border-lab-ink bg-lab-yellow shadow-pop-sm' : done ? 'border-lab-ink bg-lab-green' : 'border-lab-ink/20 bg-white opacity-60'
                }`}
              >
                <span aria-hidden>{done ? '✅' : s.emoji}</span>
              </button>
              {i < STEPS.length - 1 && <span className={`h-1 w-1.5 rounded-full sm:w-8 ${done ? 'bg-lab-green' : 'bg-cyan-200/30'}`} aria-hidden />}
            </li>
          );
        })}
      </ol>

      <LabGuide tips={tips} />

      {/* overflow-x-clip (not hidden): the slide animation is clipped but sticky parts inside still stick. */}
      <section className="card-comic lab-panel overflow-x-clip p-4 sm:p-6">
        <h2 className="font-display mb-3 text-center text-2xl font-black sm:mb-5 sm:text-4xl">
          <span aria-hidden>{STEPS[step].emoji}</span> {t(STEPS[step].title)}
        </h2>
        {step > 0 && first && second && (
          <p className="-mt-1 mb-4 flex items-center justify-center gap-2 text-base font-bold text-lab-ink/80 sm:mb-5 sm:text-lg" aria-label={t('creator.yourHero', { a: animalName(first, lang), b: animalName(second, lang) })}>
            <span className="flex items-center gap-1 rounded-full bg-lab-mist px-3 py-1" aria-hidden>
              <span className="text-xl leading-none">{first.emoji}</span> {animalName(first, lang)}
            </span>
            <span className="font-black text-lab-purple" aria-hidden>
              +
            </span>
            <span className="flex items-center gap-1 rounded-full bg-lab-mist px-3 py-1" aria-hidden>
              <span className="text-xl leading-none">{second.emoji}</span> {animalName(second, lang)}
            </span>
          </p>
        )}

        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div
            key={step}
            custom={direction}
            initial={{ x: direction > 0 ? -60 : 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: direction > 0 ? 60 : -60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            className="flex flex-col gap-5"
          >
            {step === 0 && (
              <>
                <AnimalGrid value={animals} onChange={setAnimals} layout={fusionLayout} onLayoutChange={setFusionLayout} onSurprise={surpriseMe} />
              </>
            )}

            {step === 1 && (
              <>
                <MultiChipPicker
                  options={visiblePowers()}
                  selected={powers}
                  onChange={setPowers}
                  addPlaceholder={t('creator.addPower')}
                  customEmoji="🌟"
                  max={MAX_PICKS}
                />
              </>
            )}

            {step === 2 && (
              <>
                <MultiChipPicker
                  options={visibleWear()}
                  selected={outfit}
                  onChange={setOutfit}
                  addPlaceholder={t('creator.addWear')}
                  customEmoji="🎁"
                  knownLabels={[...gearLabels, ...customGear]}
                  max={MAX_PICKS}
                />
                <div className="flex flex-col items-center gap-3 border-t-2 border-dashed border-lab-ink/15 pt-5">
                  <p className="text-lg font-bold">{t('creator.colors')}</p>
                  <ColorPicker selected={colors} onChange={setColors} />
                </div>
              </>
            )}

            {step === 3 && (
              <MultiChipPicker
                options={visibleGear()}
                selected={outfit}
                onChange={(next) => {
                  const added = next.filter((o) => !outfit.includes(o) && !gearLabels.includes(o));
                  if (added.length) setCustomGear((g) => [...g, ...added]);
                  setOutfit(next);
                }}
                addPlaceholder={t('creator.addGear')}
                customEmoji="✨"
                knownLabels={[...wearLabels, ...customWear]}
                max={MAX_PICKS}
              />
            )}

            {step === 4 && (
              <div className="flex flex-col items-center gap-4">
                <p className="text-center text-lg text-lab-ink/70">{t('creator.pickUpTo', { max: MAX_TRAITS })}</p>
                <div className="shine-wave grid w-full grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
                  {visiblePersonality().map((idea) => {
                    const chosen = traits.includes(idea);
                    const shown = personalityName(idea, lang);
                    const cut = shown.lastIndexOf(' ');
                    const emoji = shown.slice(cut + 1);
                    const full = !chosen && traits.length >= MAX_TRAITS;
                    return (
                      <motion.button
                        key={idea}
                        type="button"
                        aria-pressed={chosen}
                        disabled={full}
                        onClick={() => {
                          playSound(chosen ? 'unpop' : 'pop');
                          setTraits(chosen ? traits.filter((trait) => trait !== idea) : [...traits, idea]);
                        }}
                        whileTap={full ? undefined : { scale: 0.94 }}
                        className={`relative flex min-h-[64px] items-center gap-2 rounded-2xl border-[3px] px-3 text-start text-base font-bold transition-colors disabled:opacity-40 sm:text-lg ${
                          chosen ? 'border-lab-ink bg-lab-pink text-white' : 'tile-soft border-lab-purple/25'
                        }`}
                      >
                        <span className="text-3xl" aria-hidden>
                          {emoji}
                        </span>
                        <span>{shown.slice(0, cut)}</span>
                        {chosen && (
                          <span className="absolute -top-2 -end-2 flex size-6 items-center justify-center rounded-full border-2 border-white bg-lab-yellow text-sm text-lab-ink shadow" aria-hidden>
                            ✓
                          </span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
                {customTraits.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2">
                    {customTraits.map((trait) => (
                      <button
                        key={trait}
                        type="button"
                        onClick={() => setTraits(traits.filter((x) => x !== trait))}
                        aria-label={t('creator.removeItem', { label: trait })}
                        className="flex min-h-11 items-center gap-2 rounded-full border-[3px] border-lab-ink bg-lab-pink px-3 font-bold text-white"
                      >
                        ✏️ {trait} <span aria-hidden>✕</span>
                      </button>
                    ))}
                  </div>
                )}
                <form
                  className="flex w-full max-w-xl gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const text = traitDraft.trim();
                    if (text && !traits.includes(text) && traits.length < MAX_TRAITS) setTraits([...traits, text]);
                    setTraitDraft('');
                  }}
                >
                  <input
                    className="input-kid text-center"
                    placeholder={t('creator.ownTrait')}
                    value={traitDraft}
                    maxLength={40}
                    onChange={(e) => setTraitDraft(e.target.value)}
                    aria-label={t('creator.ownTraitLabel')}
                    disabled={traits.length >= MAX_TRAITS}
                  />
                  <button type="submit" disabled={!traitDraft.trim() || traits.length >= MAX_TRAITS} className="btn-3d shrink-0 bg-lab-green text-white">
                    {t('creator.add')}
                  </button>
                </form>
              </div>
            )}

            {step === 5 && (
              <>
                <div className="mx-auto flex w-full max-w-xl flex-col gap-3 sm:flex-row">
                  <input
                    className="input-kid text-center text-xl"
                    placeholder={t('creator.namePlaceholder')}
                    value={name}
                    maxLength={MAX_HERO_NAME}
                    onChange={(e) => setName(e.target.value)}
                    aria-label={t('creator.nameLabel')}
                  />
                  <Button3D variant="purple" onClick={suggest} className="shrink-0">
                    <Wand2 className="size-6" aria-hidden />
                    {t('creator.suggestName')}
                  </Button3D>
                </div>

                <div className="shine-wave grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
                  {PICKER_STYLES.map((s) => (
                    <motion.button
                      key={s.id}
                      type="button"
                      aria-pressed={artStyle === s.id}
                      onClick={() => {
                        playSound('pop');
                        setArtStyle(s.id);
                      }}
                      whileTap={{ scale: 0.95 }}
                      className={`flex min-h-[96px] flex-col items-center justify-center rounded-2xl border-[3px] p-2 font-bold ${
                        artStyle === s.id ? 'border-lab-ink bg-lab-purple text-white ring-4 ring-lab-yellow' : 'tile-soft border-lab-purple/25'
                      }`}
                    >
                      <span className="text-4xl" aria-hidden>
                        {s.emoji}
                      </span>
                      <span className="text-lg">{styleLabel(s.id, lang)}</span>
                      <span className="hidden text-sm opacity-80 sm:block">{styleHint(s.id, lang)}</span>
                    </motion.button>
                  ))}
                </div>

              </>
            )}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Navigation (RTL): "back" on the right, "next" on the left. Sticky: always reachable on phones too. */}
      <div className="sticky bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-2 rounded-3xl bg-lab-night/85 p-2 shadow-soft backdrop-blur">
        {step > 0 ? (
          <Button3D variant="white" onClick={() => goTo(step - 1)} aria-label={t('creator.back')} className="px-3 sm:px-5">
            <ArrowRight className="size-6 ltr:-scale-x-100" aria-hidden />
            <span className="hidden sm:inline">{t('creator.back')}</span>
          </Button3D>
        ) : (
          <span />
        )}

        {isLast ? (
          // Phones: the rocket + a small coin price; the label shows from sm up.
          <Button3D variant="pink" size="lg" onClick={launch} disabled={!ready} aria-label={t('creator.launch')} className="px-4 sm:px-6">
            <Rocket className="size-6" aria-hidden />
            <span className="hidden sm:inline">{t('creator.launch')}</span>
            {/* The price: a small coin on phones, "🪙 1" with text from sm up */}
            <span className="sm:hidden">
              <CreditCost pictures={1} compact />
            </span>
            <span className="hidden sm:inline-flex">
              <CreditCost pictures={1} />
            </span>
          </Button3D>
        ) : (
          <Button3D
            variant="yellow"
            size="lg"
            onClick={() => goTo(step + 1)}
            disabled={step === 0 && !ready}
            aria-label={step === 0 && !ready ? t('creator.nextNeedsAnimals') : t('creator.next')}
            className="gap-1.5 px-4 sm:gap-2 sm:px-6"
          >
            {t('creator.next')}
            <ArrowLeft className="size-5 ltr:-scale-x-100 sm:size-6" aria-hidden />
          </Button3D>
        )}
      </div>
    </div>
  );
}

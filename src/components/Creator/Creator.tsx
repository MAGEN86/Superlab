import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Dices, Repeat2, Rocket, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { ANIMALS, ART_STYLES, OUTFIT, PERSONALITY_IDEAS, POWERS } from '../../data/options';
import { suggestHeroName } from '../../services/aiService';
import type { AnimalChoice, ArtStyle, FusionLayout, HeroDraft } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { AnimalGrid, type AnimalSlots } from './AnimalGrid';
import { ColorPicker } from './ColorPicker';
import { MultiChipPicker } from './MultiChipPicker';

interface CreatorProps {
  /** Pre-fill when coming back from the card to edit. */
  initial?: HeroDraft;
  onLaunch: (draft: HeroDraft) => void;
}

const STEPS = [
  { emoji: '🧬', title: 'בחרו שתי חיות' },
  { emoji: '⚡', title: 'איזה כוחות-על?' },
  { emoji: '🦸', title: 'מה הגיבור לובש?' },
  { emoji: '🏷️', title: 'שם וסגנון' },
] as const;

/** Step-by-step hero builder: one simple question per screen, big next / back buttons. */
export function Creator({ initial, onLaunch }: CreatorProps) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [animals, setAnimals] = useState<AnimalSlots>(initial?.animals ?? [null, null]);
  const [fusionLayout, setFusionLayout] = useState<FusionLayout>(initial?.fusionLayout ?? 'top-bottom');
  const [artStyle, setArtStyle] = useState<ArtStyle>(initial?.artStyle ?? 'comic');
  const [name, setName] = useState(initial?.name ?? '');
  const [powers, setPowers] = useState<string[]>(initial?.powers ?? []);
  const [outfit, setOutfit] = useState<string[]>(initial?.outfit ?? []);
  const [colors, setColors] = useState<string[]>(initial?.colors ?? ['#ef4444', '#2563eb', '#facc15']);
  const [personality, setPersonality] = useState(initial?.personality ?? '');
  const [showPersonality, setShowPersonality] = useState(Boolean(initial?.personality));
  const [nameAttempt, setNameAttempt] = useState(0);

  const [first, second] = animals;
  const ready = first !== null && second !== null;
  const isLast = step === STEPS.length - 1;

  const goTo = (next: number) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const surpriseMe = () => {
    const i = Math.floor(Math.random() * ANIMALS.length);
    let j = Math.floor(Math.random() * (ANIMALS.length - 1));
    if (j >= i) j++;
    setAnimals([ANIMALS[i], ANIMALS[j]]);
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
    setName(suggestHeroName(draft, nameAttempt));
    setNameAttempt((n) => n + 1);
  };

  const launch = () => {
    const draft = buildDraft();
    if (draft) onLaunch(draft);
  };

  const layoutText = (a: AnimalChoice, b: AnimalChoice) =>
    fusionLayout === 'free'
      ? `🌀 ${a.nameHe} ו${b.nameHe} מעורבבים`
      : fusionLayout === 'top-bottom'
        ? `⬆️ ראש של ${a.nameHe} · ⬇️ גוף של ${b.nameHe}`
        : `⬆️ ראש של ${b.nameHe} · ⬇️ גוף של ${a.nameHe}`;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      {/* Progress: tap a done step to go back */}
      <ol className="flex items-center justify-center gap-2 sm:gap-4" aria-label="שלבי היצירה">
        {STEPS.map((s, i) => {
          const done = i < step;
          const current = i === step;
          return (
            <li key={s.title} className="flex items-center gap-2 sm:gap-4">
              <button
                type="button"
                onClick={() => (done || (i > step && ready) ? goTo(i) : undefined)}
                disabled={!done && !(i > step && ready)}
                aria-current={current ? 'step' : undefined}
                aria-label={`שלב ${i + 1}: ${s.title}`}
                className={`flex size-12 items-center justify-center rounded-full border-[3px] text-2xl transition-all sm:size-14 ${
                  current ? 'scale-110 border-lab-ink bg-lab-yellow shadow-pop-sm' : done ? 'border-lab-ink bg-lab-green' : 'border-lab-ink/20 bg-white opacity-60'
                }`}
              >
                <span aria-hidden>{done ? '✅' : s.emoji}</span>
              </button>
              {i < STEPS.length - 1 && <span className={`h-1 w-4 rounded-full sm:w-10 ${done ? 'bg-lab-green' : 'bg-lab-ink/15'}`} aria-hidden />}
            </li>
          );
        })}
      </ol>

      <section className="card-comic overflow-hidden p-4 sm:p-6">
        <h2 className="font-display mb-5 text-center text-3xl font-black sm:text-4xl">
          <span aria-hidden>{STEPS[step].emoji}</span> {STEPS[step].title}
        </h2>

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
                <AnimalGrid value={animals} onChange={setAnimals} />
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <Button3D variant="sky" onClick={surpriseMe}>
                    <Dices className="size-6" aria-hidden />
                    הפתע אותי! 🎲
                  </Button3D>
                </div>
                {ready && (
                  <div className="flex flex-col items-center gap-3 rounded-2xl bg-lab-cream p-4">
                    <p className="text-center text-lg font-bold">{layoutText(first, second)}</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFusionLayout((l) => (l === 'top-bottom' ? 'bottom-top' : 'top-bottom'))}
                        className="btn-3d bg-white text-base"
                      >
                        <Repeat2 className="size-5" aria-hidden />
                        להחליף למעלה ולמטה
                      </button>
                      <button
                        type="button"
                        aria-pressed={fusionLayout === 'free'}
                        onClick={() => setFusionLayout((l) => (l === 'free' ? 'top-bottom' : 'free'))}
                        className={`btn-3d text-base ${fusionLayout === 'free' ? 'bg-lab-purple text-white' : 'bg-white'}`}
                      >
                        🌀 לערבב חופשי
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {step === 1 && (
              <>
                <p className="text-center text-lg text-lab-ink/70">אפשר לבחור כמה שרוצים 💪</p>
                <MultiChipPicker
                  options={POWERS}
                  selected={powers}
                  onChange={setPowers}
                  addPlaceholder="איזה כוח המצאתם?"
                  customEmoji="🌟"
                />
              </>
            )}

            {step === 2 && (
              <>
                <MultiChipPicker
                  options={OUTFIT}
                  selected={outfit}
                  onChange={setOutfit}
                  addPlaceholder="איזה אביזר עוד?"
                  customEmoji="🎁"
                />
                <div className="flex flex-col items-center gap-3 border-t-2 border-dashed border-lab-ink/15 pt-5">
                  <p className="text-lg font-bold">🎨 צבעי התלבושת (עד 3)</p>
                  <ColorPicker selected={colors} onChange={setColors} />
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <div className="mx-auto flex w-full max-w-xl flex-col gap-3 sm:flex-row">
                  <input
                    className="input-kid text-center text-xl"
                    placeholder="איך קוראים לגיבור?"
                    value={name}
                    maxLength={24}
                    onChange={(e) => setName(e.target.value)}
                    aria-label="שם הגיבור"
                  />
                  <Button3D variant="purple" onClick={suggest} className="shrink-0">
                    <Wand2 className="size-6" aria-hidden />
                    הצע לי שם
                  </Button3D>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
                  {ART_STYLES.map((s) => (
                    <motion.button
                      key={s.id}
                      type="button"
                      aria-pressed={artStyle === s.id}
                      onClick={() => setArtStyle(s.id)}
                      whileTap={{ scale: 0.95 }}
                      className={`flex min-h-[96px] flex-col items-center justify-center rounded-2xl border-[3px] p-2 font-bold ${
                        artStyle === s.id ? 'border-lab-ink bg-lab-purple text-white ring-4 ring-lab-yellow' : 'border-lab-ink/30 bg-white'
                      }`}
                    >
                      <span className="text-4xl" aria-hidden>
                        {s.emoji}
                      </span>
                      <span className="text-lg">{s.labelHe}</span>
                      <span className="hidden text-sm opacity-80 sm:block">{s.hintHe}</span>
                    </motion.button>
                  ))}
                </div>

                {showPersonality ? (
                  <div className="flex flex-col items-center gap-3">
                    <input
                      className="input-kid max-w-xl"
                      placeholder="למשל: אוהב לרקוד, קצת שובב..."
                      value={personality}
                      maxLength={40}
                      onChange={(e) => setPersonality(e.target.value)}
                      aria-label="אופי מיוחד"
                    />
                    <div className="flex flex-wrap justify-center gap-2">
                      {PERSONALITY_IDEAS.map((idea) => (
                        <button
                          key={idea}
                          type="button"
                          onClick={() => setPersonality(idea)}
                          className="min-h-[48px] rounded-full border-2 border-lab-ink/30 bg-lab-cream px-4 text-base font-bold hover:bg-lab-yellow"
                        >
                          {idea}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setShowPersonality(true)} className="mx-auto min-h-[48px] text-lg font-bold text-lab-purple underline">
                    😄 להוסיף אופי מיוחד? (לא חובה)
                  </button>
                )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Navigation – "back" on the right, "next" on the left (RTL) */}
      <div className="flex items-center justify-between gap-3">
        {step > 0 ? (
          <Button3D variant="white" onClick={() => goTo(step - 1)}>
            <ArrowRight className="size-6" aria-hidden />
            הקודם
          </Button3D>
        ) : (
          <span />
        )}
        {isLast ? (
          <Button3D variant="pink" size="lg" onClick={launch} disabled={!ready}>
            <Rocket className="size-7" aria-hidden />
            שגרו את הגיבור! 🚀
          </Button3D>
        ) : (
          <Button3D variant="yellow" size="lg" onClick={() => goTo(step + 1)} disabled={step === 0 && !ready}>
            {step === 0 && !ready ? 'בחרו שתי חיות' : 'הבא'}
            <ArrowLeft className="size-7" aria-hidden />
          </Button3D>
        )}
      </div>
    </div>
  );
}

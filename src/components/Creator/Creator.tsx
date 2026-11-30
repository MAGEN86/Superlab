import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Dices, Rocket, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { visibleAnimals, visibleGear, visiblePersonality, visiblePowers, visibleWear } from '../../data/catalog';
import { ART_STYLES, GEAR, PERSONALITY_IDEAS, WEAR } from '../../data/options';
import { suggestHeroName } from '../../services/aiService';
import { playSound } from '../../services/sound';
import type { ArtStyle, FusionLayout, HeroDraft } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { CreditCost } from '../ui/CreditCost';
import { LabGuide } from '../ui/LabGuide';
import { SecretLabSign } from '../ui/SecretLab';
import { FusionPicker } from './FusionPicker';
import { AnimalGrid, type AnimalSlots } from './AnimalGrid';
import { ColorPicker } from './ColorPicker';
import { MultiChipPicker } from './MultiChipPicker';

interface CreatorProps {
  /** Pre-fill when coming back from the card to edit. */
  initial?: HeroDraft;
  onLaunch: (draft: HeroDraft) => void;
}

const STEPS = [
  { emoji: '🧬', title: 'בחרו שתי חיות', tips: ['בחרו שתי חיות, ואני אערבב אותן במבחנה! 🧪', 'לא מחליטים? לחצו על "תפתיע אותי" 🎲', 'החיה הראשונה נותנת ראש וידיים, השנייה – רגליים!'] },
  { emoji: '⚡', title: 'איזה כוחות-על?', tips: ['איזה כוחות יהיו לגיבור? אפשר כמה שרוצים!', 'יש לכם רעיון משלכם? לחצו על "משהו אחר" ✨'] },
  { emoji: '🦸', title: 'מה הגיבור לובש?', tips: ['גלימה? כתר? חליפת חלל? אתם המעצבים! 👗', 'בחרו עד 3 צבעים לתלבושת 🎨'] },
  { emoji: '⚔️', title: "נשקים וגאדג'טים", tips: ['כל נשק אצלנו הוא צעצוע קסום וזוהר ✨', "לא חייבים נשק – גם גאדג'ט מגניב מספיק! ⌚"] },
  { emoji: '😄', title: 'איזה אופי יש לגיבור?', tips: ['איך הגיבור מתנהג? בחרו אופי אחד או כתבו בעצמכם!', 'האופי ישפיע על הסיפורים שלו 📖'] },
  { emoji: '🏷️', title: 'שם וסגנון', tips: ['איך קוראים לגיבור? אפשר לבקש ממני רעיון 🪄', 'בחרו סגנון ציור – ואז שגרו! 🚀'] },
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
  // Wear and gear share one `outfit` list; free-text items typed on the weapons step are remembered here,
  // so each step shows only its own "משהו אחר" items.
  const [customGear, setCustomGear] = useState<string[]>([]);
  const wearLabels = WEAR.map((w) => w.labelHe);
  const gearLabels = GEAR.map((g) => g.labelHe);
  const customWear = outfit.filter((o) => !wearLabels.includes(o) && !gearLabels.includes(o) && !customGear.includes(o));
  const [colors, setColors] = useState<string[]>(initial?.colors ?? ['#ef4444', '#2563eb', '#facc15']);
  const [personality, setPersonality] = useState(initial?.personality ?? '');
  const [nameAttempt, setNameAttempt] = useState(0);

  const [first, second] = animals;
  const ready = first !== null && second !== null;
  const isLast = step === STEPS.length - 1;

  const goTo = (next: number) => {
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
    setName(suggestHeroName(draft, nameAttempt));
    setNameAttempt((n) => n + 1);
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
      <ol className="flex items-center justify-center gap-1 sm:gap-4" aria-label="שלבי היצירה">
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
                aria-label={`שלב ${i + 1}: ${s.title}`}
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

      <LabGuide tips={STEPS[step].tips} />

      {/* overflow-x-clip (not hidden): the slide animation is clipped but sticky parts inside still stick. */}
      <section className="card-comic overflow-x-clip p-4 sm:p-6">
        <h2 className="font-display mb-3 text-center text-2xl font-black sm:mb-5 sm:text-4xl">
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
                <AnimalGrid value={animals} onChange={setAnimals}>
                  {/* Right under the two slots – not after the long list of animals. */}
                  <div className="flex justify-center">
                    <Button3D variant="sky" onClick={surpriseMe}>
                      <Dices className="size-6" aria-hidden />
                      תפתיע אותי! 🎲
                    </Button3D>
                  </div>
                </AnimalGrid>
                {/* Head / body: at the bottom of the page, after choosing the animals. */}
                {first && second && <FusionPicker first={first} second={second} value={fusionLayout} onChange={setFusionLayout} />}
              </>
            )}

            {step === 1 && (
              <>
                <p className="text-center text-lg text-lab-ink/70">אפשר לבחור כמה שרוצים 💪</p>
                <MultiChipPicker
                  options={visiblePowers()}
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
                  options={visibleWear()}
                  selected={outfit}
                  onChange={setOutfit}
                  addPlaceholder="מה עוד הוא לובש?"
                  customEmoji="🎁"
                  knownLabels={[...gearLabels, ...customGear]}
                />
                <div className="flex flex-col items-center gap-3 border-t-2 border-dashed border-lab-ink/15 pt-5">
                  <p className="text-lg font-bold">🎨 צבעי התלבושת (עד 3)</p>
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
                addPlaceholder="איזה נשק או גאדג'ט המצאתם?"
                customEmoji="✨"
                knownLabels={[...wearLabels, ...customWear]}
              />
            )}

            {step === 4 && (
              <div className="flex flex-col items-center gap-4">
                <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
                  {visiblePersonality().map((idea) => {
                    const chosen = personality === idea;
                    const cut = idea.lastIndexOf(' ');
                    const emoji = idea.slice(cut + 1);
                    return (
                      <motion.button
                        key={idea}
                        type="button"
                        aria-pressed={chosen}
                        onClick={() => {
                          playSound(chosen ? 'unpop' : 'pop');
                          setPersonality(chosen ? '' : idea);
                        }}
                        whileTap={{ scale: 0.94 }}
                        className={`flex min-h-[64px] items-center gap-2 rounded-2xl border-[3px] px-3 text-start text-base font-bold sm:text-lg ${
                          chosen ? 'border-lab-ink bg-lab-pink text-white ring-4 ring-lab-yellow' : 'border-lab-ink/30 bg-white hover:bg-lab-cream'
                        }`}
                      >
                        <span className="text-3xl" aria-hidden>
                          {emoji}
                        </span>
                        <span>{idea.slice(0, cut)}</span>
                      </motion.button>
                    );
                  })}
                </div>
                <input
                  className="input-kid max-w-xl text-center"
                  placeholder="✏️ או כתבו אופי משלכם..."
                  value={PERSONALITY_IDEAS.includes(personality) ? '' : personality}
                  maxLength={40}
                  onChange={(e) => setPersonality(e.target.value)}
                  aria-label="אופי מיוחד משלכם"
                />
              </div>
            )}

            {step === 5 && (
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
                      onClick={() => {
                        playSound('pop');
                        setArtStyle(s.id);
                      }}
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

              </>
            )}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Navigation (RTL): "back" on the right, the chosen animals in the middle (every step), "next" on the left.
          Sticky: always reachable on phones too. */}
      <div className="sticky bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 rounded-3xl bg-lab-night/80 p-2 shadow-soft backdrop-blur sm:gap-3">
        {step > 0 ? (
          <Button3D variant="white" onClick={() => goTo(step - 1)} aria-label="הקודם" className="justify-self-start px-3 sm:px-5">
            <ArrowRight className="size-6" aria-hidden />
            <span className="hidden sm:inline">הקודם</span>
          </Button3D>
        ) : (
          <span />
        )}

        {first || second ? (
          <span className="flex min-w-0 items-center justify-center gap-0.5 text-white sm:gap-1" aria-label="החיות שבחרתם">
            {[first, second].map((animal, i) => (
              <span key={i} className="contents">
                {i === 1 && (
                  <span className="text-lg font-black text-lab-neon" aria-hidden>
                    +
                  </span>
                )}
                {animal ? (
                  step === 0 ? (
                    <button
                      type="button"
                      onClick={() => setAnimals(i === 0 ? [null, second] : [first, null])}
                      aria-label={`הסר את ${animal.nameHe}`}
                      className="flex min-h-11 min-w-0 items-center gap-1 rounded-full bg-white/10 px-1.5 text-sm font-bold hover:bg-white/20 sm:px-3"
                    >
                      <span className="text-2xl leading-none" aria-hidden>
                        {animal.emoji}
                      </span>
                      <span className="hidden truncate lg:inline">{animal.nameHe}</span>
                    </button>
                  ) : (
                    <span className="flex min-h-11 min-w-0 items-center gap-1 rounded-full bg-white/10 px-1.5 text-sm font-bold sm:px-3" title={animal.nameHe}>
                      <span className="text-2xl leading-none" aria-hidden>
                        {animal.emoji}
                      </span>
                      <span className="hidden truncate lg:inline">{animal.nameHe}</span>
                      <span className="sr-only lg:hidden">{animal.nameHe}</span>
                    </span>
                  )
                ) : (
                  <span className="flex size-11 items-center justify-center rounded-full border-2 border-dashed border-white/30 text-xl opacity-60 grayscale" aria-label={`חיה ${i + 1} – עוד לא נבחרה`}>
                    🐾
                  </span>
                )}
              </span>
            ))}
          </span>
        ) : (
          <span />
        )}

        {isLast ? (
          // Phones: just the rocket (keeps the animals in the middle of the bar steady); the price shows from sm up.
          <Button3D variant="pink" size="lg" onClick={launch} disabled={!ready} aria-label="שגרו את הגיבור!" className="min-w-[6.75rem] justify-self-end px-4 sm:min-w-0 sm:px-6">
            <Rocket className="size-6" aria-hidden />
            <span className="hidden sm:inline">שגרו את הגיבור!</span>
            <span className="hidden sm:inline-flex">
              <CreditCost pictures={1} />
            </span>
          </Button3D>
        ) : (
          <Button3D variant="yellow" size="lg" onClick={() => goTo(step + 1)} disabled={step === 0 && !ready} className="min-w-[6.75rem] justify-self-end px-2.5 sm:min-w-0 sm:px-6">
            {step === 0 && !ready ? 'בחרו שתי חיות' : 'הבא'}
            <ArrowLeft className="size-6" aria-hidden />
          </Button3D>
        )}
      </div>
    </div>
  );
}

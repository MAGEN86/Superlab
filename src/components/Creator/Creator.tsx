import { motion } from 'framer-motion';
import { Dices, Rocket, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { ANIMALS, ART_STYLES, FUSION_LAYOUTS, OUTFIT, PERSONALITY_IDEAS, POWERS } from '../../data/options';
import { suggestHeroName } from '../../services/aiService';
import type { AnimalChoice, ArtStyle, FusionLayout, HeroDraft } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { Chip } from '../ui/Chip';
import { Section } from '../ui/Section';
import { AnimalPicker } from './AnimalPicker';
import { ColorPicker } from './ColorPicker';
import { HeroPreview } from './HeroPreview';
import { MultiChipPicker } from './MultiChipPicker';

interface CreatorProps {
  /** Pre-fill when coming back from the card to edit. */
  initial?: HeroDraft;
  onLaunch: (draft: HeroDraft) => void;
}

type AnimalSlots = [AnimalChoice | null, AnimalChoice | null];

function layoutLabel(id: FusionLayout, a: AnimalChoice | null, b: AnimalChoice | null): string {
  const first = a?.nameHe ?? 'חיה 1';
  const second = b?.nameHe ?? 'חיה 2';
  if (id === 'top-bottom') return `${first} למעלה, ${second} למטה`;
  if (id === 'bottom-top') return `${second} למעלה, ${first} למטה`;
  return 'מיזוג חופשי';
}

/** Hero creation screen: choices on the start (right) side, live preview on the end (left) side. */
export function Creator({ initial, onLaunch }: CreatorProps) {
  const [animals, setAnimals] = useState<AnimalSlots>(initial?.animals ?? [null, null]);
  const [fusionLayout, setFusionLayout] = useState<FusionLayout>(initial?.fusionLayout ?? 'top-bottom');
  const [artStyle, setArtStyle] = useState<ArtStyle>(initial?.artStyle ?? 'comic');
  const [name, setName] = useState(initial?.name ?? '');
  const [powers, setPowers] = useState<string[]>(initial?.powers ?? []);
  const [outfit, setOutfit] = useState<string[]>(initial?.outfit ?? []);
  const [colors, setColors] = useState<string[]>(initial?.colors ?? ['#ef4444', '#2563eb', '#facc15']);
  const [personality, setPersonality] = useState(initial?.personality ?? '');
  const [nameAttempt, setNameAttempt] = useState(0);

  const [first, second] = animals;
  const ready = first !== null && second !== null;

  const setSlot = (index: 0 | 1, animal: AnimalChoice | null) =>
    setAnimals((prev) => (index === 0 ? [animal, prev[1]] : [prev[0], animal]));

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

  const launchButton = (
    <Button3D variant="pink" size="lg" onClick={launch} disabled={!ready} className="w-full">
      <Rocket className="size-7" aria-hidden />
      שגרו את הגיבור! 🚀
    </Button3D>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
      {/* Choices – first in DOM = right side in RTL */}
      <div className="flex flex-col gap-5">
        <Section emoji="🧬" title="שילוב שתי חיות" hint="חובה לבחור שתיים">
          <AnimalPicker slotLabel="חיה ראשונה" slotEmoji="1️⃣" value={first} otherId={second?.id} onChange={(a) => setSlot(0, a)} />
          <AnimalPicker slotLabel="חיה שנייה" slotEmoji="2️⃣" value={second} otherId={first?.id} onChange={(a) => setSlot(1, a)} />
          <Button3D variant="sky" onClick={surpriseMe} className="self-start">
            <Dices className="size-6" aria-hidden />
            הפתע אותי! 🎲
          </Button3D>
        </Section>

        <Section emoji="🧩" title="איך לחבר אותן?" hint="מי למעלה ומי למטה">
          <div className="flex flex-wrap gap-3">
            {FUSION_LAYOUTS.map((l) => (
              <Chip
                key={l.id}
                emoji={l.emoji}
                label={layoutLabel(l.id, first, second)}
                selected={fusionLayout === l.id}
                onToggle={() => setFusionLayout(l.id)}
              />
            ))}
          </div>
        </Section>

        <Section emoji="🏷️" title="שם הגיבור">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              className="input-kid"
              placeholder="איך קוראים לגיבור?"
              value={name}
              maxLength={24}
              onChange={(e) => setName(e.target.value)}
              aria-label="שם הגיבור"
            />
            <Button3D variant="purple" onClick={suggest} disabled={!ready} className="shrink-0">
              <Wand2 className="size-6" aria-hidden />
              הצע לי שם
            </Button3D>
          </div>
        </Section>

        <Section emoji="⚡" title="כוחות-על" hint="אפשר לבחור כמה">
          <MultiChipPicker
            options={POWERS}
            selected={powers}
            onChange={setPowers}
            addPlaceholder="המצאתם כוח חדש? כתבו כאן..."
            customEmoji="🌟"
          />
        </Section>

        <Section emoji="🦸" title="לבוש, אביזרים ונשקים" hint="אפשר לבחור כמה">
          <MultiChipPicker
            options={OUTFIT}
            selected={outfit}
            onChange={setOutfit}
            addPlaceholder="עוד אביזר? כתבו כאן..."
            customEmoji="🎁"
          />
          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-2 text-lg font-bold">
              <span className="text-2xl" aria-hidden>
                🎨
              </span>
              צבעי התלבושת (עד 3)
            </p>
            <ColorPicker selected={colors} onChange={setColors} />
          </div>
        </Section>

        <Section emoji="🖌️" title="סגנון הציור">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {ART_STYLES.map((s) => (
              <motion.button
                key={s.id}
                type="button"
                aria-pressed={artStyle === s.id}
                onClick={() => setArtStyle(s.id)}
                whileTap={{ scale: 0.95 }}
                className={`flex min-h-[72px] flex-col items-center justify-center rounded-2xl border-[3px] p-2 font-bold shadow-pop-sm ${
                  artStyle === s.id ? 'border-lab-ink bg-lab-purple text-white ring-4 ring-lab-yellow' : 'border-lab-ink/60 bg-white'
                }`}
              >
                <span className="text-3xl" aria-hidden>
                  {s.emoji}
                </span>
                <span className="text-lg">{s.labelHe}</span>
                <span className="text-sm opacity-80">{s.hintHe}</span>
              </motion.button>
            ))}
          </div>
        </Section>

        <Section emoji="😄" title="אופי מיוחד" hint="לא חובה">
          <input
            className="input-kid"
            placeholder="למשל: אוהב לרקוד, קצת שובב..."
            value={personality}
            maxLength={40}
            onChange={(e) => setPersonality(e.target.value)}
            aria-label="אופי מיוחד"
          />
          <div className="flex flex-wrap gap-2">
            {PERSONALITY_IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => setPersonality(idea)}
                className="min-h-[48px] rounded-full border-2 border-lab-ink/40 bg-lab-cream px-4 text-base font-bold hover:bg-lab-yellow"
              >
                {idea}
              </button>
            ))}
          </div>
        </Section>

        <div className="lg:hidden">{launchButton}</div>
      </div>

      {/* Preview – first on small screens so it's always visible, sticky on the end (left) side on desktop */}
      <aside className="card-comic order-first flex flex-col gap-4 p-4 sm:p-6 lg:sticky lg:top-24 lg:order-none">
        <h2 className="font-display text-center text-xl font-black sm:text-2xl">🔬 הגיבור במעבדה</h2>
        <HeroPreview
          animals={animals}
          fusionLayout={fusionLayout}
          artStyle={artStyle}
          name={name}
          powers={powers}
          outfit={outfit}
          colors={colors}
        />
        <div className="hidden lg:block">{launchButton}</div>
      </aside>
    </div>
  );
}

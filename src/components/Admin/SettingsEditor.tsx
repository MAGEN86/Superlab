import type { AppConfig } from '../../types/appConfig';
import { VoicePicker } from './VoicePicker';

interface SettingsEditorProps {
  draft: AppConfig;
  onChange: (next: AppConfig) => void;
  /** The read-aloud voices the children hear now (saved). */
  savedVoices: AppConfig['voices'];
}

const FEATURES: readonly { id: keyof AppConfig['features']; emoji: string; label: string; hint: string }[] = [
  { id: 'story', emoji: '📖', label: 'ספרי סיפורים', hint: 'כפתור "סיפור" בכרטיס הגיבור ובגלריה' },
  { id: 'coloring', emoji: '🖍️', label: 'דפי צביעה', hint: 'כפתור "דף צביעה" בכרטיס הגיבור' },
  { id: 'readAloud', emoji: '🔊', label: 'הקראה', hint: 'כפתור "הקרא לי" בספר' },
  { id: 'hall', emoji: '🏛️', label: 'היכל הגיבורים', hint: 'הדלת הרביעית בעמוד הבית – לכולם (כבוי: רק את/ה רואה אותה)' },
];

/** Feature switches, AI limits and the announcement banner. */
export function SettingsEditor({ draft, onChange, savedVoices }: SettingsEditorProps) {
  const setFeature = (id: keyof AppConfig['features'], on: boolean) => onChange({ ...draft, features: { ...draft.features, [id]: on } });
  const setLimit = (id: keyof AppConfig['limits'], value: number) => onChange({ ...draft, limits: { ...draft.limits, [id]: value } });
  const setCredit = (id: keyof AppConfig['credits'], value: number) => onChange({ ...draft, credits: { ...draft.credits, [id]: value } });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card-comic flex flex-col gap-3 p-5">
        <h3 className="font-display text-xl font-black">🎛️ מה פתוח באתר</h3>
        {FEATURES.map((f) => (
          <label key={f.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl bg-lab-mist px-4 py-2">
            <input
              type="checkbox"
              checked={draft.features[f.id]}
              onChange={(e) => setFeature(f.id, e.target.checked)}
              className="size-6 accent-lab-purple"
            />
            <span className="text-2xl" aria-hidden>
              {f.emoji}
            </span>
            <span className="flex-1">
              <span className="block font-bold">{f.label}</span>
              <span className="block text-sm text-lab-ink/60">{f.hint}</span>
            </span>
          </label>
        ))}
      </section>

      <section className="card-comic flex flex-col gap-3 p-5">
        <h3 className="font-display text-xl font-black">🤖 מגבלות AI (שומרות על התקציב)</h3>
        <label className="flex flex-col gap-1 font-bold">
          🎨 ציורים ליום לכל משתמש
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={500}
            className="input-kid"
            value={draft.limits.imagesPerUserPerDay}
            onChange={(e) => setLimit('imagesPerUserPerDay', Number(e.target.value))}
          />
          <span className="text-sm font-normal text-lab-ink/60">כל גיבור = ציור אחד, ספר = ציור לכל עמוד, דף צביעה = ציור אחד. 0 = בלי ציורים.</span>
        </label>
        <label className="flex flex-col gap-1 font-bold">
          ⏱️ בקשות AI לדקה לכל משתמש
          <input
            type="number"
            inputMode="numeric"
            min={5}
            max={300}
            className="input-kid"
            value={draft.limits.requestsPerMinute}
            onChange={(e) => setLimit('requestsPerMinute', Number(e.target.value))}
          />
        </label>
      </section>

      <section className="card-comic flex flex-col gap-3 p-5 lg:col-span-2">
        <h3 className="font-display text-xl font-black">🪙 קרדיטים</h3>
        <p className="text-sm text-lab-ink/70">
          כל ציור של ה-AI עולה קרדיטים: גיבור = ציור אחד, דף צביעה = ציור אחד (פעם אחת לכל גיבור), ספר = ציור לכל עמוד. טקסט והקראה – חינם.
          את הקרדיטים של כל משתמש (גם שלך) משנים בלשונית "משתמשים".
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 font-bold">
            🎨 קרדיטים לכל ציור
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={20}
              className="input-kid"
              value={draft.credits.perImage}
              onChange={(e) => setCredit('perImage', Number(e.target.value))}
            />
            <span className="text-sm font-normal text-lab-ink/60">0 = ציורים בחינם.</span>
          </label>
          <label className="flex flex-col gap-1 font-bold">
            🎁 מתנת הצטרפות למשתמש חדש
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={1000}
              className="input-kid"
              value={draft.credits.signupGift}
              onChange={(e) => setCredit('signupGift', Number(e.target.value))}
            />
            <span className="text-sm font-normal text-lab-ink/60">14 = שני גיבורים, שני דפי צביעה ושני ספרים של 5 עמודים.</span>
          </label>
        </div>
      </section>

      <VoicePicker draft={draft} onChange={onChange} saved={savedVoices} />

      <section className="card-comic flex flex-col gap-3 p-5 lg:col-span-2">
        <h3 className="font-display text-xl font-black">📢 הודעה לכל המשתמשים</h3>
        <label className="flex flex-col gap-1 font-bold">
          מופיעה בפס צהוב בראש המעבדה (ריק = בלי הודעה)
          <input
            className="input-kid"
            value={draft.announcement}
            onChange={(e) => onChange({ ...draft, announcement: e.target.value })}
            maxLength={300}
            placeholder="למשל: חדש במעבדה – 5 חיות חדשות! 🦄"
          />
        </label>
      </section>
    </div>
  );
}

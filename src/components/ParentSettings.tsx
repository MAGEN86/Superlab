import { motion } from 'framer-motion';
import { Volume2, X } from 'lucide-react';
import { useEffect } from 'react';
import { useSpeech } from '../hooks/useSpeech';
import { activeProvider, hasApiKeys } from '../services/aiService';
import { liveSpeechAvailable, VOICES } from '../services/speechService';
import type { AppSettings } from '../services/storage';

interface ParentSettingsProps {
  settings: AppSettings;
  onChange: (settings: AppSettings) => void;
  onClose: () => void;
}

const PROVIDER_LABEL = { gemini: 'Google Gemini', openai: 'OpenAI', mock: 'מצב הדגמה (ללא AI)' } as const;

/** Small parents' panel: demo-mode switch + which AI engine is active. */
export function ParentSettings({ settings, onChange, onClose }: ParentSettingsProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const keys = hasApiKeys();
  const provider = activeProvider();
  const aiVoice = liveSpeechAvailable();
  const preview = useSpeech({ voice: settings.ttsVoice });

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-lab-ink/60 p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="parent-settings-title"
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        className="card-comic relative flex w-full max-w-md flex-col gap-5 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="סגירה"
          className="absolute end-3 top-3 flex size-12 items-center justify-center rounded-full hover:bg-lab-ink/10"
        >
          <X className="size-6" aria-hidden />
        </button>
        <h2 id="parent-settings-title" className="font-display text-2xl font-black">
          👨‍👩‍👧 הגדרות הורים
        </h2>

        <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-4 rounded-2xl border-[3px] border-lab-ink/20 p-3">
          <span className="flex flex-col">
            <span className="text-lg font-bold">🎭 מצב הדגמה</span>
            <span className="text-sm text-lab-ink/70">ציורים וטקסטים לדוגמה, בלי שימוש ב-AI ובלי עלות</span>
          </span>
          <input
            type="checkbox"
            className="peer sr-only"
            checked={settings.demoMode || !keys}
            disabled={!keys}
            onChange={(e) => onChange({ ...settings, demoMode: e.target.checked })}
          />
          <span
            aria-hidden
            className="relative h-8 w-14 shrink-0 rounded-full bg-lab-ink/20 transition-colors peer-checked:bg-lab-green peer-disabled:opacity-60 after:absolute after:top-1 after:start-1 after:size-6 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:-translate-x-6 ltr:peer-checked:after:translate-x-6"
          />
        </label>

        <p className="rounded-2xl bg-lab-cream p-3 text-base">
          <strong>מנוע פעיל:</strong> {PROVIDER_LABEL[provider]}
        </p>

        {aiVoice && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-lg font-bold">🔊 הקול של "הקרא לי"</legend>
            <div className="grid grid-cols-2 gap-2">
              {VOICES.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={settings.ttsVoice === v.id}
                  onClick={() => {
                    preview.stop();
                    onChange({ ...settings, ttsVoice: v.id });
                  }}
                  className={`min-h-[52px] rounded-2xl border-[3px] px-2 text-start text-sm font-bold ${
                    settings.ttsVoice === v.id ? 'border-lab-ink bg-lab-purple text-white ring-4 ring-lab-yellow' : 'border-lab-ink/30 bg-white'
                  }`}
                >
                  <span aria-hidden>{v.emoji}</span> {v.labelHe}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => (preview.speaking || preview.loading ? preview.stop() : preview.speak('שלום! אני הקול שיקריא לכם את הסיפורים של הגיבורים.'))}
              className="btn-3d bg-lab-sky text-base"
            >
              <Volume2 className="size-5" aria-hidden />
              {preview.loading ? 'מכין קול... ⏳' : preview.speaking ? 'עצור ⏹️' : 'שמע דוגמה'}
            </button>
          </fieldset>
        )}
        {!keys && (
          <div className="flex flex-col gap-1 text-sm text-lab-ink/70">
            <p>לא הוגדרו מפתחות API, ולכן האפליקציה רצה במצב הדגמה. כדי לחבר AI:</p>
            <ol className="list-decimal ps-5">
              <li>
                מעתיקים את הקובץ <bdi dir="ltr" className="font-mono">.env.example</bdi>
              </li>
              <li>
                ושומרים אותו בשם <bdi dir="ltr" className="font-mono">.env.local</bdi>
              </li>
              <li>ממלאים מפתח ומפעילים מחדש את השרת.</li>
            </ol>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

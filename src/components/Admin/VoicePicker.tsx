import { useEffect, useState } from 'react';
import { TTS_VOICES } from '../../data/ttsVoices';
import { questionVoiceStatus, recordQuestionVoices, sampleVoice, type VoiceStatus } from '../../services/hallVoice';
import type { AppConfig } from '../../types/appConfig';

interface VoicePickerProps {
  draft: AppConfig;
  onChange: (next: AppConfig) => void;
  /** The voices the children hear now (saved). */
  saved: AppConfig['voices'];
}

const ROWS = [
  { kind: 'story', label: '📖 הקול שמקריא את הסיפורים', hint: '"הקרא לי" ו"לפני השינה" בספרים. עמודים שכבר הוקלטו במכשיר בקול הקודם יוקלטו מחדש.' },
  { kind: 'questions', label: '🦉 פרופסור ינשופי – שאלות הקרב', hint: 'מקריא את שאלת הקרב ברגע שהדו-קרב מופיע בהיכל.' },
] as const;

/** 🎙️ Admin: pick the books' voice and פרופסור ינשופי's, listen first, and record the battle questions once. */
export function VoicePicker({ draft, onChange, saved }: VoicePickerProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<VoiceStatus | null>(null);
  const [recording, setRecording] = useState(false);
  const questionsVoice = draft.voices.questions;

  useEffect(() => {
    let live = true;
    questionVoiceStatus(questionsVoice).then(
      (s) => live && setStatus(s),
      () => live && setStatus(null),
    );
    return () => {
      live = false;
    };
  }, [questionsVoice]);

  const listen = async (kind: 'story' | 'questions') => {
    setBusy(kind);
    setError('');
    try {
      await sampleVoice(draft.voices[kind], kind);
    } catch {
      setError('😕 לא הצלחנו להשמיע – אולי הקול עמוס. נסו שוב בעוד רגע.');
    } finally {
      setBusy(null);
    }
  };

  const record = async () => {
    setRecording(true);
    setError('');
    try {
      await recordQuestionVoices(questionsVoice, setStatus);
    } catch {
      setError('😕 ההקלטה נעצרה (הקול של Google עמוס). לחצו שוב – ממשיכים מאיפה שעצרנו.');
    } finally {
      setRecording(false);
    }
  };

  const done = status !== null && status.ready === status.total;
  return (
    <section className="card-comic flex flex-col gap-3 p-5 lg:col-span-2">
      <h3 className="font-display text-xl font-black">🎙️ קולות הקראה</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {ROWS.map((row) => (
          <div key={row.kind} className="flex flex-col gap-1 font-bold">
            <label htmlFor={`voice-${row.kind}`}>{row.label}</label>
            <div className="flex gap-2">
              <select
                id={`voice-${row.kind}`}
                className="input-kid min-w-0 flex-1"
                value={draft.voices[row.kind]}
                onChange={(e) => onChange({ ...draft, voices: { ...draft.voices, [row.kind]: e.target.value } })}
              >
                {TTS_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.male ? '👨' : '👩'} {v.id} – {v.he}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void listen(row.kind)}
                disabled={busy !== null}
                className="btn-3d shrink-0 bg-lab-sky px-4 text-white disabled:opacity-60"
              >
                {busy === row.kind ? '⏳' : '▶️ להשמיע'}
              </button>
            </div>
            <span className="text-sm font-normal text-lab-ink/60">{row.hint}</span>
            {draft.voices[row.kind] !== saved[row.kind] && <span className="text-sm text-lab-orange">💾 עוד לא נשמר – הילדים ישמעו אותו אחרי "שמירה".</span>}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-lab-mist px-4 py-3">
        <span className="flex-1 font-bold">
          🦉 שאלות הקרב מוקלטות מראש בקול {questionsVoice}:{' '}
          {status ? (done ? `✅ כל ${status.total} מוכנות (עברית + אנגלית)` : `${status.ready} מתוך ${status.total}`) : '…'}
          <span className="block text-sm font-normal text-lab-ink/60">
            כל שאלה מוקלטת פעם אחת לכולם (עם ניקוד, בשביל הגייה נכונה). שאלה שלא הוקלטה – הדו-קרב פשוט שקט.
          </span>
        </span>
        <button type="button" onClick={() => void record()} disabled={recording || done} className="btn-3d bg-lab-purple text-white disabled:opacity-60">
          {recording ? `⏳ מקליטים… ${status ? `${status.ready}/${status.total}` : ''}` : done ? '✅ מוקלט' : '🎙️ להקליט את השאלות'}
        </button>
      </div>
      {error && (
        <p role="alert" className="font-bold text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}

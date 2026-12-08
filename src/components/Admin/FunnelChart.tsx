import { LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi } from '../../services/appConfig';
import { funnelRows, STEP_LABELS } from './adminFormat';

const RANGES = [7, 14, 30] as const;

/** "🪜 איפה ילדים עוזבים?": how many users reached each step, the biggest drop in orange. */
export function FunnelChart() {
  const [days, setDays] = useState<number>(14);
  const [data, setData] = useState<{ step: string; users: number }[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    adminApi
      .funnel(days)
      .then((res) => live && (setData(res.steps), setFailed(false)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [days]);

  const { rows, worst } = funnelRows(data ?? []);

  return (
    <section className="card-comic flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-black">🪜 איפה ילדים עוזבים?</h2>
        <div className="flex gap-1" role="group" aria-label="טווח ימים">
          {RANGES.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days === d}
              onClick={() => setDays(d)}
              className={`min-h-10 rounded-xl border-2 border-lab-ink px-3 text-sm font-bold ${days === d ? 'bg-lab-yellow' : 'bg-white'}`}
            >
              {d} ימים
            </button>
          ))}
        </div>
      </div>
      <p className="text-sm text-lab-ink/60">כמה משתמשים שונים הגיעו לכל שלב (בלי החשבון שלך). בכתום – השלב שבו הכי הרבה עוזבים.</p>
      {failed && <p role="alert" className="font-bold text-red-700">😕 לא הצלחנו לטעון. נסו "רענון".</p>}
      {!data && !failed && <LoaderCircle className="mx-auto size-8 animate-spin text-lab-purple" aria-label="טוען" />}
      {data && rows[0]?.users === 0 && <p className="font-bold text-lab-ink/70">עוד אין נתונים בטווח הזה.</p>}
      {data && rows[0]?.users > 0 && (
        <ol className="flex flex-col gap-1.5">
          {rows.map((r) => (
            <li key={r.step} className="grid grid-cols-[minmax(8rem,12rem)_1fr_auto] items-center gap-2 text-sm">
              <span className="truncate font-bold">{STEP_LABELS[r.step] ?? r.step}</span>
              <span className="h-6 overflow-hidden rounded-lg bg-lab-mist">
                <span
                  className={`block h-full rounded-lg ${r.step === worst ? 'bg-lab-orange' : r.step.startsWith('story') ? 'bg-lab-pink' : 'bg-lab-purple'}`}
                  style={{ width: `${Math.max(r.ofAll, r.users ? 2 : 0)}%` }}
                />
              </span>
              <span className="whitespace-nowrap font-bold tabular-nums">
                {r.users} <span className="text-lab-ink/50">({r.ofAll}%)</span>
                {r.drop > 0 && <span className={r.step === worst ? 'ms-1 text-orange-700' : 'ms-1 text-lab-ink/50'}>−{r.drop}%</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

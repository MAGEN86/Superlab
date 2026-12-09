import { LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi } from '../../services/appConfig';
import { SITE_URL } from '../../services/source';
import { sourceRows } from './adminFormat';

const RANGES = [7, 30, 90] as const;

/** "📣 מאיפה הגיעו?": new users per link source (?src=), plus those who came without one. */
export function SourcesChart() {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<{ newUsers: number; sources: { source: string; users: number }[] } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    adminApi
      .sources(days)
      .then((res) => live && (setData(res), setFailed(false)))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [days]);

  const rows = data ? sourceRows(data.newUsers, data.sources) : [];

  return (
    <section className="card-comic flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-black">📣 מאיפה הגיעו משתמשים חדשים?</h2>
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
      <p className="text-sm text-lab-ink/60">
        לפי הקישור שהביא אותם. קישור משלכם לפוסט או לקבוצה:{' '}
        <span dir="ltr" className="allow-select font-mono font-bold text-lab-ink">
          {SITE_URL}/?src=fb-moms
        </span>{' '}
        (במקום fb-moms – כל שם באנגלית קטנה).
      </p>
      {failed && <p role="alert" className="font-bold text-red-700">😕 לא הצלחנו לטעון. נסו "רענון".</p>}
      {!data && !failed && <LoaderCircle className="mx-auto size-8 animate-spin text-lab-purple" aria-label="טוען" />}
      {data && data.newUsers === 0 && rows.length === 0 && <p className="font-bold text-lab-ink/70">עוד אין משתמשים חדשים בטווח הזה.</p>}
      {rows.length > 0 && (
        <ol className="flex flex-col gap-1.5">
          {rows.map((r) => (
            <li key={r.source} className="grid grid-cols-[minmax(8rem,12rem)_1fr_auto] items-center gap-2 text-sm">
              <span className="truncate font-bold">{r.label}</span>
              <span className="h-6 overflow-hidden rounded-lg bg-lab-mist">
                <span
                  className={`block h-full rounded-lg ${r.source === '' ? 'bg-lab-ink/25' : r.source.startsWith('share-') ? 'bg-lab-pink' : 'bg-lab-purple'}`}
                  style={{ width: `${Math.max(r.percent, r.users ? 2 : 0)}%` }}
                />
              </span>
              <span className="whitespace-nowrap font-bold tabular-nums">
                {r.users} <span className="text-lab-ink/50">({r.percent}%)</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

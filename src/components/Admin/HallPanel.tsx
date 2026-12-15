import { LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { adminApi, type AdminHall, type AdminHallEntry, type AdminHallWinner, type AdminUser } from '../../services/appConfig';
import { hallWeekEnds } from '../../services/hall';
import { ConfirmBubble } from '../ui/ConfirmBubble';
import { formatDate, formatDateTime, hallRanking, winShare } from './adminFormat';

const STATUS: Record<AdminHallEntry['status'], { label: string; className: string }> = {
  pending: { label: '⏳ מחכה לאישור', className: 'bg-amber-200' },
  approved: { label: '✅ מוצג', className: 'bg-lime-200' },
  rejected: { label: '❌ נדחה', className: 'bg-rose-200' },
  removed: { label: '🗑️ הוצא', className: 'bg-slate-200' },
};
const WINNER_STATUS: Record<AdminHallWinner['status'], string> = {
  pending: '⏳ מחכה לאישור שלך',
  approved: '👑 אושר',
  skipped: '👌 לא השבוע',
  none: '— אין מנצח (לא היו מספיק קרבות)',
};

/** A hall picture, any status (loaded with the owner's session; the public picture shows approved ones only). */
function HallThumb({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    let live = true;
    adminApi
      .hallPicture(id)
      .then((u) => {
        url = u;
        if (live) setSrc(u);
        else URL.revokeObjectURL(u);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return src ? (
    <img src={src} alt="" className="size-16 shrink-0 rounded-xl border-2 border-lab-ink object-cover sm:size-20" />
  ) : (
    <span aria-hidden className="flex size-16 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-lab-ink/30 text-2xl sm:size-20">
      🏛️
    </span>
  );
}

type Ask = { entry: AdminHallEntry; decision: 'approve' | 'reject' | 'remove' };
const ASK_TEXT: Record<Ask['decision'], (name: string) => string> = {
  approve: (n) => `✅ להכניס את ${n} להיכל?`,
  reject: (n) => `❌ לדחות את ${n}? הילד/ה יוכלו לשלוח גיבור אחר.`,
  remove: (n) => `🗑️ להוציא את ${n} מההיכל? הוא לא יוכל להישלח שוב השבוע.`,
};

/** One hall hero: picture, name, the child, duels / wins, and the owner's buttons (each asks "are you sure?" first). */
function EntryRow({
  entry,
  place,
  user,
  onOpenUser,
  ask,
  onAsk,
  onConfirm,
  onCancel,
}: {
  entry: AdminHallEntry;
  place?: number;
  user?: AdminUser;
  onOpenUser: (u: AdminUser) => void;
  ask: Ask | null;
  onAsk: (a: Ask) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const asking = ask?.entry.id === entry.id;
  const status = STATUS[entry.status];
  const dim = entry.status === 'rejected' || entry.status === 'removed';
  return (
    <li className={`flex flex-wrap items-center gap-3 py-3 ${dim ? 'opacity-60' : ''}`}>
      {place !== undefined && <span className="w-8 text-center font-display text-xl font-black">{place === 1 ? '🥇' : place === 2 ? '🥈' : place === 3 ? '🥉' : place}</span>}
      <HallThumb id={entry.id} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-display text-lg leading-tight font-black">{entry.hero.name}</span>
        <span className="text-sm">
          {entry.hero.animals[0]?.emoji} {entry.hero.animals[0]?.nameHe} ➕ {entry.hero.animals[1]?.emoji} {entry.hero.animals[1]?.nameHe}
        </span>
        <span className="text-sm">
          {entry.emoji} {entry.nickname}
          {user && (
            <>
              {' · '}
              <button type="button" onClick={() => onOpenUser(user)} className="font-bold underline-offset-4 hover:underline">
                {user.name || user.email}
              </button>
            </>
          )}
        </span>
        <span className="text-xs text-lab-ink/60">נשלח {formatDateTime(entry.submitted_at)}</span>
      </div>
      <div className="flex flex-col items-end gap-1">
        <span className={`rounded-full border-2 border-lab-ink px-2 text-xs font-black ${status.className}`}>{status.label}</span>
        {entry.duels > 0 && (
          <span className="text-sm font-bold whitespace-nowrap">
            ⚔️ {entry.duels} · 🏆 {entry.wins} · {winShare(entry)}%
          </span>
        )}
      </div>
      <ConfirmBubble
        open={asking}
        question={asking ? ASK_TEXT[ask.decision](entry.hero.name) : ''}
        confirmLabel="✅ כן"
        cancelLabel="ביטול"
        confirmVariant={ask?.decision === 'approve' ? 'green' : 'orange'}
        onConfirm={onConfirm}
        onCancel={onCancel}
        className="flex gap-2"
      >
        {entry.status === 'pending' && (
          <>
            <button type="button" onClick={() => onAsk({ entry, decision: 'approve' })} className="btn-3d rounded-xl bg-lime-300 px-3 py-2 font-black">
              ✅ לאשר
            </button>
            <button type="button" onClick={() => onAsk({ entry, decision: 'reject' })} className="btn-3d rounded-xl bg-rose-200 px-3 py-2 font-black">
              ❌ לדחות
            </button>
          </>
        )}
        {entry.status === 'approved' && (
          <button type="button" onClick={() => onAsk({ entry, decision: 'remove' })} className="btn-3d rounded-xl bg-white px-3 py-2 font-black">
            🗑️ להוציא
          </button>
        )}
      </ConfirmBubble>
    </li>
  );
}

/**
 * 🏛️ The hall on the admin page: this week (what waits for approval, the race – the owner sees the ranking, kids never
 * do – and what was turned away), and the weekly winners with ✅ / ❌ for one still waiting.
 */
export function HallPanel({ users, onOpenUser }: { users: AdminUser[]; onOpenUser: (u: AdminUser) => void }) {
  const [hall, setHall] = useState<AdminHall | null>(null);
  const [failed, setFailed] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [winnerAsk, setWinnerAsk] = useState<'approve' | 'skip' | 'gift' | 'nogift' | null>(null);
  const [message, setMessage] = useState('');
  /** When the hall was loaded (the "closes in" count). */
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(() => {
    adminApi
      .hall()
      .then((h) => {
        setHall(h);
        setLoadedAt(Date.now());
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed) return <p role="alert" className="rounded-2xl bg-red-100 p-4 font-bold text-red-700">😕 לא הצלחנו לטעון את ההיכל. נסו "רענון".</p>;
  if (!hall) return <LoaderCircle className="mx-auto size-10 animate-spin text-lab-purple" aria-label="טוען" />;
  if (!hall.ready) return <p className="card-comic p-4 font-bold">🏛️ טבלת ההיכל עוד לא קיימת במסד הנתונים.</p>;

  const userOf = (id: string | null) => users.find((u) => u.id === id);
  const pending = hall.entries.filter((e) => e.status === 'pending');
  const ranked = hallRanking(hall.entries, hall.minDuels);
  const out = hall.entries.filter((e) => e.status === 'rejected' || e.status === 'removed');
  const duels = Math.round(hall.entries.reduce((n, e) => n + e.duels, 0) / 2);
  const hours = Math.max(0, Math.round((hallWeekEnds(loadedAt) - loadedAt) / 3_600_000));
  // A winner waiting for ✅ / ❌, or an approved one still waiting for the credits question.
  const waiting = hall.winners.find((w) => w.status === 'pending' || (w.status === 'approved' && w.prize == null && w.user_id));
  const prizeStep = waiting?.status === 'approved';

  const decide = async () => {
    if (!ask) return;
    const { entry, decision } = ask;
    setAsk(null);
    try {
      const res = await adminApi.hallEntry(entry.id, decision);
      setMessage(res.changed ? `✔️ ${entry.hero.name}: ${STATUS[res.status ?? entry.status].label}` : `ℹ️ ${entry.hero.name} כבר טופל.`);
    } catch {
      setMessage('😕 השינוי לא נשמר. נסו שוב.');
    }
    load();
  };
  const decideWinner = async () => {
    if (!waiting || !winnerAsk) return;
    const decision = winnerAsk;
    setWinnerAsk(null);
    try {
      setMessage((await adminApi.hallWinner(waiting.week, decision)).text);
    } catch {
      setMessage('😕 השינוי לא נשמר. נסו שוב.');
    }
    load();
  };
  const rowProps = { onOpenUser, ask, onAsk: setAsk, onConfirm: () => void decide(), onCancel: () => setAsk(null) };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: '🗓️ השבוע התחיל', value: formatDate(`${hall.week}T12:00:00`) },
          { label: '⏰ נסגר בעוד', value: hours >= 48 ? `${Math.round(hours / 24)} ימים` : `${hours} שעות` },
          { label: '🦸 גיבורים בהיכל', value: String(ranked.length) },
          { label: '⚔️ קרבות השבוע', value: String(duels) },
        ].map((s) => (
          <div key={s.label} className="card-comic flex flex-col p-3">
            <span className="text-sm font-bold text-lab-ink/70">{s.label}</span>
            <span className="font-display text-2xl font-black">{s.value}</span>
          </div>
        ))}
      </div>

      {message && (
        <p role="status" className="rounded-2xl border-[3px] border-lab-ink bg-white p-3 font-bold">
          {message}
        </p>
      )}

      {waiting && (
        <section className="card-comic flex flex-col gap-3 border-amber-400! bg-amber-50 p-4">
          <h2 className="font-display text-xl font-black">{prizeStep ? '🪙 לתת קרדיטים לגיבור השבוע?' : '👑 גיבור השבוע מחכה לאישור שלך'}</h2>
          <p className="font-bold">
            {waiting.hero?.name} · {waiting.emoji} {waiting.nickname} · ⚔️ {waiting.duels} · 🏆 {waiting.wins} ({winShare(waiting)}%)
          </p>
          <ConfirmBubble
            open={winnerAsk !== null}
            question={
              winnerAsk === 'approve'
                ? '👑 לאשר כגיבור השבוע? כתר לשבוע והגיבור בראש ההיכל.'
                : winnerAsk === 'skip'
                  ? '👌 לא השבוע? לא יהיה גיבור שבוע.'
                  : winnerAsk === 'gift'
                    ? `🪙 לתת ${hall.credits} קרדיטים במתנה?`
                    : '🚫 בלי קרדיטים?'
            }
            confirmLabel="✅ כן"
            cancelLabel="ביטול"
            confirmVariant={winnerAsk === 'approve' || winnerAsk === 'gift' ? 'green' : 'orange'}
            onConfirm={() => void decideWinner()}
            onCancel={() => setWinnerAsk(null)}
            className="flex flex-wrap gap-2"
          >
            <button type="button" onClick={() => setWinnerAsk(prizeStep ? 'gift' : 'approve')} className="btn-3d rounded-xl bg-lime-300 px-4 py-2 font-black">
              {prizeStep ? `🪙 כן, +${hall.credits} קרדיטים` : '✅ לאשר כגיבור השבוע'}
            </button>
            <button type="button" onClick={() => setWinnerAsk(prizeStep ? 'nogift' : 'skip')} className="btn-3d rounded-xl bg-white px-4 py-2 font-black">
              {prizeStep ? '🚫 בלי קרדיטים' : '❌ לא השבוע'}
            </button>
          </ConfirmBubble>
        </section>
      )}

      {pending.length > 0 && (
        <section className="card-comic flex flex-col p-4">
          <h2 className="font-display text-xl font-black">⏳ מחכים לאישור ({pending.length})</h2>
          <ul className="flex flex-col divide-y-2 divide-dashed divide-lab-ink/10">
            {pending.map((e) => (
              <EntryRow key={e.id} entry={e} user={userOf(e.user_id)} {...rowProps} />
            ))}
          </ul>
        </section>
      )}

      <section className="card-comic flex flex-col p-4">
        <h2 className="font-display text-xl font-black">🏆 המרוץ של השבוע</h2>
        <p className="text-sm text-lab-ink/70">
          רק לך: מי מוביל עכשיו. מנצח = אחוז הניצחונות הכי גבוה מבין גיבורים עם {hall.minDuels} קרבות לפחות. הילדים לא רואים דירוג.
        </p>
        {ranked.length === 0 && <p className="py-3 font-bold text-lab-ink/70">עוד אין גיבורים בהיכל השבוע.</p>}
        <ul className="flex flex-col divide-y-2 divide-dashed divide-lab-ink/10">
          {ranked.map((e, i) => (
            <EntryRow key={e.id} entry={e} place={e.duels >= hall.minDuels ? i + 1 : undefined} user={userOf(e.user_id)} {...rowProps} />
          ))}
        </ul>
      </section>

      {out.length > 0 && (
        <section className="card-comic flex flex-col p-4">
          <h2 className="font-display text-xl font-black">🚫 נדחו או הוצאו ({out.length})</h2>
          <ul className="flex flex-col divide-y-2 divide-dashed divide-lab-ink/10">
            {out.map((e) => (
              <EntryRow key={e.id} entry={e} user={userOf(e.user_id)} {...rowProps} />
            ))}
          </ul>
        </section>
      )}

      <section className="card-comic flex flex-col gap-2 p-4">
        <h2 className="font-display text-xl font-black">👑 גיבורי השבוע</h2>
        {hall.winners.length === 0 && <p className="font-bold text-lab-ink/70">עוד לא נסגר אף שבוע.</p>}
        <ul className="flex flex-col divide-y-2 divide-dashed divide-lab-ink/10">
          {hall.winners.map((w) => {
            const u = userOf(w.user_id);
            return (
              <li key={w.week} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="font-black">🗓️ {formatDate(`${w.week}T12:00:00`)}</span>
                {w.hero && <span className="font-bold">{w.hero.name}</span>}
                {w.nickname && (
                  <span>
                    {w.emoji} {w.nickname}
                  </span>
                )}
                {u && (
                  <button type="button" onClick={() => onOpenUser(u)} className="font-bold underline-offset-4 hover:underline">
                    {u.name || u.email}
                  </button>
                )}
                {w.duels > 0 && (
                  <span className="text-sm">
                    ⚔️ {w.duels} · 🏆 {w.wins} ({winShare(w)}%)
                  </span>
                )}
                <span className="ms-auto text-sm font-bold">
                  {WINNER_STATUS[w.status]}
                  {w.status === 'approved' && (w.prize ? ` · 🪙 +${w.prize}` : w.prize === 0 ? ' · בלי קרדיטים' : '')}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

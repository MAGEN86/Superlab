import { LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useHeroes } from '../../hooks/useHeroes';
import { adminApi, type AdminHall, type AdminHallEntry, type AdminHallWinner, type AdminLabHero, type AdminUser } from '../../services/appConfig';
import { canShowInHall, hallWeekEnds } from '../../services/hall';
import type { HallHero } from '../../types/hall';
import { ConfirmBubble } from '../ui/ConfirmBubble';
import { formatDate, formatDateTime, hallRanking, winShare } from './adminFormat';

const STATUS: Record<AdminHallEntry['status'], { label: string; className: string }> = {
  pending: { label: '⏳ מחכה לאישור', className: 'bg-amber-200' },
  approved: { label: '✅ מוצג בהיכל', className: 'bg-lime-200' },
  rejected: { label: '❌ נדחה', className: 'bg-rose-200' },
  removed: { label: '🗑️ הוצא', className: 'bg-slate-200' },
};
const WINNER_STATUS: Record<AdminHallWinner['status'], string> = {
  pending: '⏳ מחכה לאישור שלך',
  approved: '👑 אושר',
  skipped: '👌 לא הוצג',
  none: '— לא היו מספיק קרבות',
};

/** A hall picture, any status (loaded with the owner's session; the public picture shows approved ones only). */
function HallThumb({ id, size = 'size-16 sm:size-20' }: { id: string; size?: string }) {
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
    <img src={src} alt="" className={`${size} shrink-0 rounded-xl border-2 border-lab-ink object-cover`} />
  ) : (
    <span aria-hidden className={`${size} flex shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-lab-ink/30 text-2xl`}>
      🏛️
    </span>
  );
}

/** One number with its name under it (easy to read at a glance). */
function Stat({ value, label, strong = false }: { value: ReactNode; label: string; strong?: boolean }) {
  return (
    <div className={`flex min-w-16 flex-col items-center rounded-xl px-2 py-1 ${strong ? 'bg-amber-200' : 'bg-lab-mist'}`}>
      <span className="font-display text-xl leading-tight font-black">{value}</span>
      <span className="text-xs font-bold text-lab-ink/70">{label}</span>
    </div>
  );
}

const animalsLine = (hero: HallHero) => `${hero.animals[0]?.emoji} ${hero.animals[0]?.nameHe} ➕ ${hero.animals[1]?.emoji} ${hero.animals[1]?.nameHe}`;

type Decision = 'approve' | 'reject' | 'remove' | 'champion' | 'labRemove';
type Ask = { id: string; name: string; decision: Decision };
const ASK_TEXT: Record<Decision, (name: string) => string> = {
  approve: (n) => `✅ להכניס את ${n} להיכל?`,
  reject: (n) => `❌ לדחות את ${n}? הילד/ה יוכלו לשלוח גיבור אחר.`,
  remove: (n) => `🗑️ להוציא את ${n} מההיכל? הוא לא יוכל להישלח שוב השבוע.`,
  champion: (n) => `👑 להציג את ${n} עכשיו כגיבור ההיכל? הוא יחליף את מי שמוצג, בלי קרדיטים.`,
  labRemove: (n) => `🗑️ להוציא את גיבור המעבדה ${n} מההיכל?`,
};
const BUTTON: Record<Decision, { label: string; className: string }> = {
  approve: { label: '✅ לאשר', className: 'bg-lime-300' },
  reject: { label: '❌ לדחות', className: 'bg-rose-200' },
  remove: { label: '🗑️ להוציא', className: 'bg-white' },
  champion: { label: '👑 להציג כמנצח', className: 'bg-amber-200' },
  labRemove: { label: '🗑️ להוציא', className: 'bg-white' },
};

interface AskProps {
  ask: Ask | null;
  onAsk: (a: Ask) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

/** The row's buttons – each asks "are you sure?" in a bubble first. */
function Actions({ id, name, decisions, ask, onAsk, onConfirm, onCancel }: { id: string; name: string; decisions: Decision[] } & AskProps) {
  const asking = ask?.id === id;
  if (!decisions.length) return null;
  return (
    <ConfirmBubble
      open={asking}
      question={asking ? ASK_TEXT[ask.decision](name) : ''}
      confirmLabel="✅ כן"
      cancelLabel="ביטול"
      confirmVariant={ask?.decision === 'approve' || ask?.decision === 'champion' ? 'green' : 'orange'}
      onConfirm={onConfirm}
      onCancel={onCancel}
      className="flex flex-wrap gap-2"
    >
      {decisions.map((d) => (
        <button key={d} type="button" onClick={() => onAsk({ id, name, decision: d })} className={`btn-3d rounded-xl px-3 py-2 text-sm font-black ${BUTTON[d].className}`}>
          {BUTTON[d].label}
        </button>
      ))}
    </ConfirmBubble>
  );
}

/**
 * One hall hero as a card: the place (in the race), the picture, the name and the child, the numbers in labelled boxes,
 * the status and the buttons. Phones: stacked; wider screens: one line.
 */
function EntryCard({ entry, place, minDuels, user, onOpenUser, ...askProps }: { entry: AdminHallEntry; place?: number; minDuels?: number; user?: AdminUser; onOpenUser: (u: AdminUser) => void } & AskProps) {
  const status = STATUS[entry.status];
  const dim = entry.status === 'rejected' || entry.status === 'removed';
  const missing = minDuels !== undefined && entry.status === 'approved' ? Math.max(0, minDuels - entry.duels) : 0;
  const decisions: Decision[] = entry.status === 'pending' ? ['approve', 'reject'] : entry.status === 'approved' ? ['champion', 'remove'] : [];
  return (
    <li className={`flex flex-col gap-3 rounded-2xl border-2 border-lab-ink/15 bg-white p-3 md:flex-row md:items-center ${dim ? 'opacity-60' : ''}`}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {place !== undefined && (
          <span className="w-9 shrink-0 text-center font-display text-2xl font-black" aria-label={`מקום ${place}`}>
            {place === 1 ? '🥇' : place === 2 ? '🥈' : place === 3 ? '🥉' : place}
          </span>
        )}
        <HallThumb id={entry.id} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-display text-xl leading-tight font-black text-balance">{entry.hero.name}</span>
          <span className="text-sm">{animalsLine(entry.hero)}</span>
          <span className="text-sm font-bold">
            {entry.emoji} {entry.nickname}
            {user && (
              <>
                <span className="font-normal text-lab-ink/50"> · </span>
                <button type="button" onClick={() => onOpenUser(user)} className="font-normal text-lab-purple underline underline-offset-4">
                  {user.name || user.email}
                </button>
              </>
            )}
          </span>
          <span className="text-xs text-lab-ink/60">נשלח {formatDateTime(entry.submitted_at)}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {entry.status === 'approved' && (
          <>
            <Stat value={entry.duels} label="קרבות" />
            <Stat value={entry.wins} label="ניצחונות" />
            <Stat value={entry.duels ? `${winShare(entry)}%` : '—'} label="אחוז" strong={place === 1} />
          </>
        )}
        <div className="flex flex-col items-start gap-1">
          <span className={`rounded-full border-2 border-lab-ink px-2 text-xs font-black ${status.className}`}>{status.label}</span>
          {missing > 0 && <span className="text-xs font-bold text-lab-ink/60">עוד {missing} קרבות כדי להתמודד</span>}
        </div>
      </div>
      <Actions id={entry.id} name={entry.hero.name} decisions={decisions} {...askProps} />
    </li>
  );
}

/** A section with a title (and an optional line under it). */
function Section({ title, note, children, className = '' }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card-comic flex flex-col gap-3 p-4 ${className}`}>
      <div>
        <h2 className="font-display text-xl font-black">{title}</h2>
        {note && <p className="text-sm text-lab-ink/70">{note}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * 🏛️ The hall on the admin page: who is shown as the hall's winner now (set one by hand), the winner waiting for ✅ /
 * 🪙, heroes waiting for approval, the race (the owner only – kids never see a ranking), the 🧪 lab heroes (the owner's
 * own, up to 4, never winners), what was turned away and the winners so far.
 */
export function HallPanel({ users, onOpenUser }: { users: AdminUser[]; onOpenUser: (u: AdminUser) => void }) {
  const [hall, setHall] = useState<AdminHall | null>(null);
  const [failed, setFailed] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [winnerAsk, setWinnerAsk] = useState<'approve' | 'skip' | 'gift' | 'nogift' | 'clear' | null>(null);
  const [message, setMessage] = useState('');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  /** When the hall was loaded (the "closes in" count). */
  const [loadedAt, setLoadedAt] = useState(0);
  const { heroes } = useHeroes();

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
  const duels = Math.round([...hall.entries, ...hall.lab].reduce((n, e) => n + e.duels, 0) / 2);
  const hours = Math.max(0, Math.round((hallWeekEnds(loadedAt) - loadedAt) / 3_600_000));
  // A winner waiting for ✅ / ❌, or an approved one still waiting for the credits question.
  const waiting = hall.winners.find((w) => w.status === 'pending' || (w.status === 'approved' && w.prize == null && w.user_id));
  const prizeStep = waiting?.status === 'approved';
  const shown = hall.winners.find((w) => w.week === hall.championWeek && w.status === 'approved' && w.hero);
  const labIds = new Set(hall.lab.map((l) => l.hero_id));
  const myHeroes = heroes.filter((h) => canShowInHall(h) && !labIds.has(h.id));

  const run = async (job: () => Promise<string>) => {
    setBusy(true);
    try {
      setMessage(await job());
    } catch {
      setMessage('😕 השינוי לא נשמר. נסו שוב.');
    }
    setBusy(false);
    load();
  };
  const decide = () => {
    if (!ask) return;
    const { id, name, decision } = ask;
    setAsk(null);
    void run(async () => {
      if (decision === 'champion') {
        await adminApi.setChampion(id);
        return `👑 ${name} מוצג עכשיו בראש ההיכל כגיבור ההיכל.`;
      }
      if (decision === 'labRemove') {
        await adminApi.removeLabHero(id);
        return `🗑️ ${name} יצא מההיכל.`;
      }
      const res = await adminApi.hallEntry(id, decision);
      return res.changed ? `✔️ ${name}: ${STATUS[res.status ?? 'approved'].label}` : `ℹ️ ${name} כבר טופל.`;
    });
  };
  const decideWinner = () => {
    const decision = winnerAsk;
    setWinnerAsk(null);
    if (!decision) return;
    void run(async () => {
      if (decision === 'clear') {
        await adminApi.clearChampion();
        return '🚫 אין עכשיו גיבור בראש ההיכל.';
      }
      if (!waiting) return '';
      return (await adminApi.hallWinner(waiting.week, decision)).text;
    });
  };
  const askProps: AskProps = { ask, onAsk: setAsk, onConfirm: decide, onCancel: () => setAsk(null) };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: '🗓️ השבוע התחיל', value: formatDate(`${hall.week}T12:00:00`) },
          { label: '⏰ נסגר בעוד', value: hours >= 48 ? `${Math.round(hours / 24)} ימים` : `${hours} שעות` },
          { label: '🦸 גיבורי ילדים', value: String(ranked.length) },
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

      {/* 👑 who the children see at the top of the hall now */}
      <Section
        title="👑 גיבור ההיכל שמוצג עכשיו"
        note={shown ? undefined : 'אין כרגע מנצח בראש ההיכל. אפשר להציג גיבור כמנצח בכפתור "👑 להציג כמנצח" ברשימות למטה.'}
        className="border-amber-400! bg-amber-50"
      >
        {shown?.hero && (
          <ConfirmBubble
            open={winnerAsk === 'clear'}
            question="🚫 להוריד את המנצח מראש ההיכל (וגם את הכתר)?"
            confirmLabel="✅ כן"
            cancelLabel="ביטול"
            onConfirm={decideWinner}
            onCancel={() => setWinnerAsk(null)}
            className="flex flex-col gap-3 md:flex-row md:items-center"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {shown.entry_id && <HallThumb id={shown.entry_id} size="size-20" />}
              <div className="flex min-w-0 flex-col">
                <span className="font-display text-xl font-black">{shown.hero.name}</span>
                <span className="text-sm font-bold">{shown.user_id ? `${shown.emoji} ${shown.nickname}` : '🧪 גיבור מעבדה'}</span>
                <span className="text-xs text-lab-ink/60">{shown.manual ? '✋ נקבע ידנית' : '⚔️ נבחר בקרבות'}</span>
              </div>
            </div>
            <button type="button" onClick={() => setWinnerAsk('clear')} className="btn-3d self-start rounded-xl bg-white px-3 py-2 text-sm font-black">
              🚫 להוריד
            </button>
          </ConfirmBubble>
        )}
      </Section>

      {waiting && (
        <Section title={prizeStep ? '🪙 לתת קרדיטים לגיבור השבוע?' : '👑 גיבור השבוע מחכה לאישור שלך'} className="border-amber-400! bg-amber-50">
          <div className="flex flex-wrap items-center gap-3">
            {waiting.entry_id && <HallThumb id={waiting.entry_id} />}
            <div className="flex flex-col">
              <span className="font-display text-xl font-black">{waiting.hero?.name}</span>
              <span className="text-sm font-bold">
                {waiting.emoji} {waiting.nickname}
              </span>
            </div>
            <Stat value={waiting.duels} label="קרבות" />
            <Stat value={waiting.wins} label="ניצחונות" />
            <Stat value={`${winShare(waiting)}%`} label="אחוז" strong />
          </div>
          <ConfirmBubble
            open={winnerAsk !== null && winnerAsk !== 'clear'}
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
            onConfirm={decideWinner}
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
        </Section>
      )}

      {pending.length > 0 && (
        <Section title={`⏳ מחכים לאישור (${pending.length})`}>
          <ul className="flex flex-col gap-2">
            {pending.map((e) => (
              <EntryCard key={e.id} entry={e} user={userOf(e.user_id)} onOpenUser={onOpenUser} {...askProps} />
            ))}
          </ul>
        </Section>
      )}

      <Section
        title="🏆 המרוץ של השבוע"
        note={`רק לך: מי מוביל עכשיו. מנצח = אחוז הניצחונות הכי גבוה מבין גיבורי ילדים עם ${hall.minDuels} קרבות לפחות. הילדים לא רואים דירוג, וגיבורי המעבדה לא מתמודדים.`}
      >
        {ranked.length === 0 ? (
          <p className="font-bold text-lab-ink/70">עוד אין גיבורי ילדים בהיכל השבוע.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {ranked.map((e, i) => (
              <EntryCard
                key={e.id}
                entry={e}
                place={e.duels >= hall.minDuels ? i + 1 : undefined}
                minDuels={hall.minDuels}
                user={userOf(e.user_id)}
                onOpenUser={onOpenUser}
                {...askProps}
              />
            ))}
          </ul>
        )}
      </Section>

      <Section
        title={`🧪 גיבורי המעבדה (${hall.lab.length} מתוך ${hall.labMax})`}
        note="גיבורים שלך שמשחקים בהיכל בכל שבוע, כדי שיהיו מספיק גיבורים לקרבות גם בהתחלה. הם מופיעים בקרבות, מוצגים עם הכינוי והאימוג'י שלך מ'🧑‍🔬 הפרופיל שלי' (מתעדכן כשנכנסים ללשונית הזו), ואף פעם לא מנצחים."
      >
        {hall.lab.length > 0 && (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {hall.lab.map((l: AdminLabHero) => (
              <li key={l.id} className="flex flex-col gap-3 rounded-2xl border-2 border-lab-ink/15 bg-white p-3">
                {/* the picture + the name get the whole row (on a phone the numbers squeezed the name to a letter a line) */}
                <div className="flex items-center gap-3">
                  <HallThumb id={l.id} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-display text-xl leading-tight font-black text-balance">{l.hero.name}</span>
                    <span className="text-sm">{animalsLine(l.hero)}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Stat value={l.duels} label="קרבות" />
                  <Stat value={l.wins} label="ניצחונות" />
                  <Stat value={l.duels ? `${winShare(l)}%` : '—'} label="אחוז" />
                  <span className="text-xs font-bold text-lab-ink/60">מתאפס בכל שבוע · לא מתמודד</span>
                </div>
                <Actions id={l.id} name={l.hero.name} decisions={['champion', 'labRemove']} {...askProps} />
              </li>
            ))}
          </ul>
        )}
        {hall.lab.length < hall.labMax &&
          (adding ? (
            <div className="flex flex-col gap-2 rounded-2xl border-2 border-dashed border-lab-ink/30 p-3">
              <p className="font-bold">איזה גיבור שלך להכניס להיכל?</p>
              {myHeroes.length === 0 ? (
                <p className="text-sm text-lab-ink/70">אין עוד גיבורים עם תמונה אמיתית בגלריה שלך.</p>
              ) : (
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
                  {myHeroes.map((h) => (
                    <li key={h.id}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setAdding(false);
                          void run(async () => {
                            await adminApi.addLabHero(h);
                            return `🧪 ${h.name} נכנס להיכל כגיבור מעבדה.`;
                          });
                        }}
                        className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-lab-ink/15 bg-white p-1.5 hover:border-lab-purple disabled:opacity-50"
                      >
                        <img src={h.imageUrl} alt="" className="aspect-square w-full rounded-lg object-cover" />
                        <span className="line-clamp-2 text-center text-xs font-bold">{h.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" onClick={() => setAdding(false)} className="self-start text-sm font-bold underline underline-offset-4">
                ביטול
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setAdding(true)} disabled={busy} className="btn-3d self-start rounded-xl bg-lab-sky px-4 py-2 font-black">
              ➕ להוסיף גיבור שלי
            </button>
          ))}
      </Section>

      {out.length > 0 && (
        <Section title={`🚫 נדחו או הוצאו (${out.length})`}>
          <ul className="flex flex-col gap-2">
            {out.map((e) => (
              <EntryCard key={e.id} entry={e} user={userOf(e.user_id)} onOpenUser={onOpenUser} {...askProps} />
            ))}
          </ul>
        </Section>
      )}

      <Section title="📜 גיבורי השבוע עד היום">
        {hall.winners.length === 0 ? (
          <p className="font-bold text-lab-ink/70">עוד לא נסגר אף שבוע.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {hall.winners.map((w) => {
              const u = userOf(w.user_id);
              return (
                <li key={w.week} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border-2 border-lab-ink/15 bg-white px-3 py-2">
                  <span className="w-28 shrink-0 font-black">🗓️ {formatDate(`${w.week}T12:00:00`)}</span>
                  <span className="min-w-0 flex-1">
                    {w.hero ? <span className="font-bold">{w.hero.name}</span> : <span className="text-lab-ink/60">—</span>}
                    {w.nickname && (
                      <span className="text-sm">
                        {' '}
                        · {w.emoji} {w.nickname}
                      </span>
                    )}
                    {!w.user_id && w.hero && <span className="text-sm"> · 🧪 גיבור מעבדה</span>}
                    {u && (
                      <button type="button" onClick={() => onOpenUser(u)} className="ms-1 text-sm text-lab-purple underline underline-offset-4">
                        {u.name || u.email}
                      </button>
                    )}
                  </span>
                  {w.duels > 0 && (
                    <span className="text-sm whitespace-nowrap">
                      ⚔️ {w.duels} · 🏆 {w.wins} ({winShare(w)}%)
                    </span>
                  )}
                  <span className="text-sm font-bold whitespace-nowrap">
                    {w.manual ? '✋ נקבע ידנית' : WINNER_STATUS[w.status]}
                    {w.status === 'approved' && !w.manual && (w.prize ? ` · 🪙 +${w.prize}` : w.prize === 0 ? ' · בלי קרדיטים' : '')}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

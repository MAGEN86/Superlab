import { LoaderCircle, RefreshCw, Save, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi, appConfig, normalizeConfig, type AdminOverview, type AdminUser } from '../../services/appConfig';
import type { AppConfig } from '../../types/appConfig';
import { Button3D } from '../ui/Button3D';
import { ActivityFeed } from './ActivityFeed';
import { formatDate, timeAgo } from './adminFormat';
import { ContentEditor } from './ContentEditor';
import { FunnelChart } from './FunnelChart';
import { SourcesChart } from './SourcesChart';
import { HallPanel } from './HallPanel';
import { PurchasesPanel } from './PurchasesPanel';
import { SettingsEditor } from './SettingsEditor';
import { AccessButton, StatusBadge, UserAvatar } from './UserBits';
import { UserDetail } from './UserDetail';

type Tab = 'overview' | 'users' | 'activity' | 'purchases' | 'hall' | 'content' | 'settings';

const TABS: readonly { id: Tab; emoji: string; label: string }[] = [
  { id: 'overview', emoji: '📊', label: 'סקירה' },
  { id: 'users', emoji: '👥', label: 'משתמשים' },
  { id: 'activity', emoji: '📜', label: 'פעילות' },
  { id: 'purchases', emoji: '🛒', label: 'קניות' },
  { id: 'hall', emoji: '🏛️', label: 'היכל' },
  { id: 'content', emoji: '🧩', label: 'תוכן' },
  { id: 'settings', emoji: '⚙️', label: 'הגדרות' },
];

interface AdminData {
  overview: AdminOverview;
  users: AdminUser[];
  adminId: string;
}

/**
 * The owner's admin page. Only shown to ADMIN_EMAIL, and every call is checked again on the server
 * (api/lab.ts `requireAdmin`) – hiding the button is just for looks.
 */
export function AdminPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [data, setData] = useState<AdminData | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [openUser, setOpenUser] = useState<AdminUser | null>(null);
  const [draft, setDraft] = useState<AppConfig>(appConfig);
  const [saved, setSaved] = useState<AppConfig>(appConfig);
  const [saving, setSaving] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  // Latest draft / saved copies for reloads (a reload keeps edits that were not saved yet).
  const draftRef = useRef(draft);
  const savedRef = useRef(saved);
  useEffect(() => {
    draftRef.current = draft;
    savedRef.current = saved;
  }, [draft, saved]);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await adminApi.overview();
      setData({
        overview: res.overview,
        users: res.users,
        adminId: res.adminId,
      });
      const config = normalizeConfig(res.config);
      if (JSON.stringify(draftRef.current) === JSON.stringify(savedRef.current)) setDraft(config);
      setSaved(config);
      setOpenUser((u) => (u ? (res.users.find((x) => x.id === u.id) ?? null) : null));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Initial fetch from the server (state is set when the response arrives).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  const save = async () => {
    setSaving('busy');
    try {
      const next = await adminApi.saveConfig(draft);
      setSaved(next);
      setDraft(next);
      setSaving('done');
    } catch {
      setSaving('failed');
    }
  };

  const showUser = (user: AdminUser) => {
    setOpenUser(user);
    setTab('users');
  };

  return (
    // The owner's page stays Hebrew (and right-to-left) in every app language.
    <div lang="he" dir="rtl" className="allow-select flex flex-col gap-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-black sm:text-4xl">🛡️ דף ניהול</h1>
        <Button3D variant="white" onClick={() => void load()} disabled={loading} aria-label="רענון">
          <RefreshCw className={`size-6 ${loading ? 'animate-spin' : ''}`} aria-hidden />
          <span className="hidden sm:inline">רענון</span>
        </Button3D>
      </div>

      <nav className="flex flex-wrap gap-2" role="tablist" aria-label="אזורי הניהול">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => {
              setTab(t.id);
              if (t.id !== 'users') setOpenUser(null);
            }}
            className={`flex min-h-[52px] items-center gap-2 rounded-2xl border-[3px] border-lab-ink px-4 text-lg font-bold shadow-pop-sm ${
              tab === t.id ? 'bg-lab-yellow' : 'bg-white hover:bg-lab-mist'
            }`}
          >
            <span aria-hidden>{t.emoji}</span>
            {t.label}
          </button>
        ))}
      </nav>

      {failed && (
        <p role="alert" className="rounded-2xl bg-red-100 p-4 font-bold text-red-700">
          😕 לא הצלחנו לטעון את נתוני הניהול. בדקו שאתם מחוברים עם חשבון המנהל ונסו "רענון".
        </p>
      )}
      {!data && loading && tab !== 'overview' && <BigLoader />}

      {/* The overview's charts load on their own, at the same time as the numbers – nothing waits for the rest. */}
      {tab === 'overview' && <Overview data={data} loading={loading} onOpenUser={showUser} />}
      {data && tab === 'users' && !openUser && (
        <UserList users={data.users} adminId={data.adminId} onOpen={setOpenUser} onChanged={() => void load()} />
      )}
      {data && tab === 'users' && openUser && (
        <UserDetail
          key={openUser.id}
          user={openUser}
          users={data.users}
          isOwner={openUser.id === data.adminId}
          onBack={() => setOpenUser(null)}
          onAccessChanged={() => void load()}
        />
      )}
      {data && tab === 'activity' && <ActivityFeed users={data.users} onOpenUser={showUser} />}
      {data && tab === 'purchases' && <PurchasesPanel users={data.users} onOpenUser={showUser} />}
      {data && tab === 'hall' && <HallPanel users={data.users} onOpenUser={showUser} />}
      {tab === 'content' && <ContentEditor draft={draft} onChange={setDraft} />}
      {tab === 'settings' && <SettingsEditor draft={draft} onChange={setDraft} savedVoices={saved.voices} />}

      {(tab === 'content' || tab === 'settings') && (
        <div className="sticky bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 flex flex-wrap items-center justify-center gap-3 rounded-3xl border-[3px] border-lab-ink bg-lab-night/95 p-3 text-white shadow-soft">
          <span className="font-bold" role="status">
            {saving === 'busy'
              ? '⏳ שומרים...'
              : dirty
                ? '✏️ יש שינויים שלא נשמרו'
                : saving === 'failed'
                  ? '😕 השמירה נכשלה – נסו שוב'
                  : saving === 'done'
                    ? '✅ נשמר! המשתמשים יקבלו את השינוי בכניסה הבאה'
                    : 'אין שינויים'}
          </span>
          <Button3D variant="green" onClick={() => void save()} disabled={!dirty || saving === 'busy'}>
            <Save className="size-6" aria-hidden />
            שמירה
          </Button3D>
          {dirty && (
            <Button3D variant="white" onClick={() => setDraft(saved)}>
              ↩️ ביטול שינויים
            </Button3D>
          )}
        </div>
      )}
    </div>
  );
}

function BigLoader() {
  return (
    <p className="flex justify-center p-10" aria-label="טוען">
      <LoaderCircle className="size-12 animate-spin text-lab-purple" aria-hidden />
    </p>
  );
}

function Tile({ emoji, label, value, hint }: { emoji: string; label: string; value: number | string; hint?: string }) {
  return (
    <div className="card-comic flex flex-col gap-1 p-4">
      <span className="text-3xl" aria-hidden>
        {emoji}
      </span>
      <span className="font-display text-3xl font-black">{value}</span>
      <span className="font-bold text-lab-ink/80">{label}</span>
      {hint && <span className="text-sm text-lab-ink/60">{hint}</span>}
    </div>
  );
}

/** Latest activity time (the same one the list shows: last action, else last sign-in), 0 when never. */
function lastSeen(u: AdminUser): number {
  const t = Date.parse(u.last_active ?? u.last_sign_in_at ?? '');
  return Number.isNaN(t) ? 0 : t;
}

/** Most recently active users first. */
function byRecentActivity(users: AdminUser[]): AdminUser[] {
  return [...users].sort((a, b) => lastSeen(b) - lastSeen(a));
}

function Overview({ data, loading, onOpenUser }: { data: AdminData | null; loading: boolean; onOpenUser: (u: AdminUser) => void }) {
  return (
    <div className="flex flex-col gap-5">
      {data ? <OverviewNumbers overview={data.overview} users={data.users} onOpenUser={onOpenUser} /> : loading && <BigLoader />}

      <FunnelChart />

      <SourcesChart />

      {data && <RecentUsers users={data.users} onOpenUser={onOpenUser} />}
    </div>
  );
}

function OverviewNumbers({ overview, users, onOpenUser }: { overview: AdminOverview; users: AdminUser[]; onOpenUser: (u: AdminUser) => void }) {
  const pending = users.filter((u) => !u.approved);
  const max = Math.max(1, ...overview.days.map((d) => Math.max(d.images, d.creations)));

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile emoji="👥" label="משתמשים רשומים" value={overview.users} hint={`${overview.approved} מאושרים`} />
        <Tile emoji="🔥" label="פעילים השבוע" value={overview.active_week} hint={`${overview.active_today} היום`} />
        <Tile emoji="🦸" label="גיבורים" value={overview.heroes} hint={`📖 ${overview.stories} ספרים · 🖍️ ${overview.coloring} דפי צביעה`} />
        <Tile emoji="🎨" label="ציורי AI היום" value={overview.images_today} hint={`🤖 ${overview.ai_today} בקשות AI היום`} />
      </div>

      {pending.length > 0 && (
        <section className="card-comic flex flex-col gap-2 border-lab-orange p-4">
          <h2 className="font-display text-xl font-black">⏳ ממתינים לאישור ({pending.length})</h2>
          {pending.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-3">
              <UserAvatar user={u} />
              <button type="button" onClick={() => onOpenUser(u)} className="min-w-0 flex-1 text-start">
                <span className="block truncate font-bold">{u.name || 'ללא שם'}</span>
                <span className="block truncate text-sm text-lab-ink/60" dir="ltr">
                  {u.email}
                </span>
              </button>
            </div>
          ))}
        </section>
      )}

      <section className="card-comic flex flex-col gap-3 p-4">
        <h2 className="font-display text-xl font-black">📈 14 הימים האחרונים</h2>
        <div className="flex h-40 items-end gap-1" role="img" aria-label="ציורים ויצירות בכל יום ב-14 הימים האחרונים">
          {overview.days.map((d) => (
            <div
              key={d.day}
              className="flex h-full flex-1 flex-col items-center justify-end gap-0.5"
              title={`${formatDate(d.day)}: ${d.images} ציורים, ${d.creations} יצירות, ${d.users} משתמשים`}
            >
              <div className="flex w-full flex-1 items-end justify-center gap-0.5">
                <span className="w-1/2 rounded-t bg-lab-purple" style={{ height: `${(d.images / max) * 100}%` }} />
                <span className="w-1/2 rounded-t bg-lab-pink" style={{ height: `${(d.creations / max) * 100}%` }} />
              </div>
              <span className="text-[10px] text-lab-ink/60">{new Date(d.day).getDate()}</span>
            </div>
          ))}
        </div>
        <p className="flex flex-wrap gap-4 text-sm">
          <span>
            <span className="me-1 inline-block size-3 rounded-sm bg-lab-purple align-middle" aria-hidden />
            ציורי AI
          </span>
          <span>
            <span className="me-1 inline-block size-3 rounded-sm bg-lab-pink align-middle" aria-hidden />
            יצירות (גיבורים, ספרים, דפי צביעה)
          </span>
        </p>
      </section>
    </>
  );
}

function RecentUsers({ users, onOpenUser }: { users: AdminUser[]; onOpenUser: (u: AdminUser) => void }) {
  const recent = byRecentActivity(users).slice(0, 5);
  return (
    <section className="card-comic flex flex-col gap-2 p-4">
      <h2 className="font-display text-xl font-black">🕒 פעילים לאחרונה</h2>
      {recent.map((u) => (
        <button
          key={u.id}
          type="button"
          onClick={() => onOpenUser(u)}
          className="flex min-h-12 items-center gap-3 rounded-2xl px-2 text-start hover:bg-lab-mist"
        >
          <UserAvatar user={u} />
          <span className="min-w-0 flex-1 truncate font-bold">{u.name || u.email}</span>
          <span className="text-sm text-lab-ink/60">{timeAgo(u.last_active ?? u.last_sign_in_at)}</span>
        </button>
      ))}
    </section>
  );
}

function UserList({
  users,
  adminId,
  onOpen,
  onChanged,
}: {
  users: AdminUser[];
  adminId: string;
  onOpen: (u: AdminUser) => void;
  onChanged: () => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = byRecentActivity(users.filter((u) => !q || `${u.name ?? ''} ${u.email ?? ''}`.toLowerCase().includes(q)));

  return (
    <div className="flex flex-col gap-3">
      <label className="relative">
        <span className="sr-only">חיפוש משתמש</span>
        <Search className="pointer-events-none absolute top-1/2 start-4 size-5 -translate-y-1/2 text-lab-ink/50" aria-hidden />
        <input className="input-kid ps-12" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="חיפוש לפי שם או מייל" />
      </label>
      {/* grid-cols-1 / min-w-0: a long email must shrink (truncate) instead of making the card wider than a phone. */}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {shown.map((u) => (
          <li key={u.id} className="card-comic flex min-w-0 flex-col gap-3 p-4">
            <div className="flex items-center gap-3">
              <UserAvatar user={u} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg font-bold" dir="auto">
                  {u.name || 'ללא שם'} {u.id === adminId && <span className="text-sm text-lab-purple">(את/ה)</span>}
                </span>
                <span className="block truncate text-sm text-lab-ink/60" dir="ltr">
                  {u.email}
                </span>
              </span>
              <StatusBadge user={u} />
            </div>
            <p className="text-sm text-lab-ink/70">
              🪙 {u.credits} · 🦸 {u.heroes} · 📖 {u.stories} · 🖍️ {u.coloring} · 🎨 היום {u.images_today} · 🕒{' '}
              {timeAgo(u.last_active ?? u.last_sign_in_at)} · 📅 {formatDate(u.created_at)}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button3D variant="sky" onClick={() => onOpen(u)}>
                👀 יצירות ופעילות
              </Button3D>
              {u.id !== adminId && <AccessButton user={u} onChanged={onChanged} />}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

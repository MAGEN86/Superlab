import { LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { adminApi, type ActivityRow, type AdminUser } from '../../services/appConfig';
import { Button3D } from '../ui/Button3D';
import { ACTIVITY_FILTERS, formatDateTime, kindLabel, matchesFilter, timeAgo, type ActivityFilter } from './adminFormat';

interface ActivityFeedProps {
  /** Only this user's activity (user page); all users when omitted. */
  userId?: string;
  users: readonly AdminUser[];
  onOpenUser?: (user: AdminUser) => void;
}

/** Newest-first log of what happened in the lab (100 at a time). */
export function ActivityFeed({ userId, users, onOpenUser }: ActivityFeedProps) {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);

  const load = useCallback(
    async (before?: number) => {
      setLoading(true);
      setFailed(false);
      try {
        const { rows: next } = await adminApi.activity(userId, before);
        setRows((prev) => (before ? [...prev, ...next] : next));
        setMore(next.length === 100);
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    // Initial fetch from the server (state is set when the response arrives).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const byId = new Map(users.map((u) => [u.id, u]));
  const shown = rows.filter((r) => matchesFilter(r.kind, filter));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="סינון פעילות">
        {ACTIVITY_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`min-h-12 rounded-2xl border-[3px] border-lab-ink px-3 text-base font-bold ${
              filter === f.id ? 'bg-lab-yellow' : 'bg-white hover:bg-lab-mist'
            }`}
          >
            <span aria-hidden>{f.emoji}</span> {f.label}
          </button>
        ))}
      </div>

      {failed && <p className="rounded-2xl bg-red-100 p-3 font-bold text-red-700">😕 לא הצלחנו לטעון את הפעילות.</p>}
      {!loading && !failed && shown.length === 0 && <p className="p-4 text-center text-lab-ink/60">אין עדיין פעילות להצגה.</p>}

      <ol className="card-comic divide-y-2 divide-lab-ink/10 overflow-hidden p-0">
        {shown.map((row) => {
          const k = kindLabel(row.kind);
          const user = row.user_id ? byId.get(row.user_id) : undefined;
          return (
            <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <span className="text-2xl" aria-hidden>
                {k.emoji}
              </span>
              <span className="font-bold">{k.label}</span>
              {row.detail && <span className="min-w-0 truncate text-lab-ink/70">· {row.detail}</span>}
              {!userId && user && (
                <button
                  type="button"
                  onClick={() => onOpenUser?.(user)}
                  className="rounded-full bg-lab-mist px-3 py-1 text-sm font-bold text-lab-purple hover:underline"
                >
                  {user.name || user.email}
                </button>
              )}
              <time dateTime={row.created_at} title={formatDateTime(row.created_at)} className="ms-auto text-sm text-lab-ink/60">
                {timeAgo(row.created_at)}
              </time>
            </li>
          );
        })}
      </ol>

      {loading && (
        <p className="flex justify-center p-3" aria-label="טוען">
          <LoaderCircle className="size-8 animate-spin text-lab-purple" aria-hidden />
        </p>
      )}
      {more && !loading && (
        <Button3D variant="white" onClick={() => void load(rows[rows.length - 1]?.id)} className="self-center">
          ⬇️ עוד פעילות
        </Button3D>
      )}
    </div>
  );
}

/** Hebrew labels + date helpers for the admin page. */

export const KIND_LABELS: Record<string, { emoji: string; label: string }> = {
  visit: { emoji: '👋', label: 'כניסה למעבדה' },
  request: { emoji: '🙋', label: 'בקשת גישה' },
  approved: { emoji: '✅', label: 'אישור גישה' },
  blocked: { emoji: '⛔', label: 'חסימת גישה' },
  hero: { emoji: '🦸', label: 'גיבור חדש' },
  story: { emoji: '📖', label: 'ספר חדש' },
  coloring: { emoji: '🖍️', label: 'דף צביעה' },
  'ai-image': { emoji: '🎨', label: 'ציור AI' },
  'ai-text': { emoji: '✍️', label: 'טקסט AI' },
  'ai-speech': { emoji: '🔊', label: 'הקראה' },
  admin: { emoji: '🛠️', label: 'שינוי בניהול' },
  credits: { emoji: '🪙', label: 'קרדיטים' },
  report: { emoji: '🚩', label: 'דיווח על תוכן' },
  'client-error': { emoji: '🐞', label: 'תקלה באפליקציה' },
  purchase: { emoji: '🛒', label: 'קניית קרדיטים' },
  hall: { emoji: '🏛️', label: 'היכל הגיבורים' },
};

export const kindLabel = (kind: string) => KIND_LABELS[kind] ?? { emoji: '•', label: kind };

export type ActivityFilter = 'all' | 'creations' | 'ai' | 'access' | 'errors';

export const ACTIVITY_FILTERS: readonly { id: ActivityFilter; emoji: string; label: string }[] = [
  { id: 'all', emoji: '📜', label: 'הכל' },
  { id: 'creations', emoji: '🦸', label: 'יצירות' },
  { id: 'ai', emoji: '🤖', label: 'שימוש ב-AI' },
  { id: 'access', emoji: '🔐', label: 'כניסות וגישה' },
  { id: 'errors', emoji: '🐞', label: 'תקלות ודיווחים' },
];

export function matchesFilter(kind: string, filter: ActivityFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'creations') return kind === 'hero' || kind === 'story' || kind === 'coloring';
  if (filter === 'ai') return kind.startsWith('ai-');
  if (filter === 'errors') return kind === 'client-error' || kind === 'report';
  return kind === 'visit' || kind === 'request' || kind === 'approved' || kind === 'blocked' || kind === 'admin' || kind === 'credits';
}

const dateTime = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const dateOnly = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' });

export const formatDateTime = (iso: string | null | undefined) => (iso ? dateTime.format(new Date(iso)) : '—');
export const formatDate = (iso: string | null | undefined) => (iso ? dateOnly.format(new Date(iso)) : '—');

/** "לפני 5 דקות" style, for "last active". */
export function timeAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'אף פעם';
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'עכשיו';
  if (minutes < 60) return `לפני ${minutes} דק׳`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `לפני ${hours} שע׳`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'אתמול' : `לפני ${days} ימים`;
}

/** custom-<english words>-<random>, matching the server's id rule. */
export function customId(labelEn: string, random = Math.random): string {
  const slug = labelEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return `custom-${slug || 'item'}-${Math.floor(random() * 36 ** 4).toString(36).padStart(4, '0')}`;
}

/* ---------- 🪜 wizard drop-off (FunnelChart) ---------- */

/** Hebrew names of the steps the app reports (services/telemetry.ts → api/lab.ts FUNNEL_STEPS). */
export const STEP_LABELS: Record<string, string> = {
  open: '👋 נכנסו לאפליקציה',
  'creator-1': '🧬 שלב 1 – חיות',
  'creator-2': '⚡ שלב 2 – כוחות',
  'creator-3': '🦸 שלב 3 – בגדים וצבעים',
  'creator-4': '⚔️ שלב 4 – נשק וגאדג׳טים',
  'creator-5': '😄 שלב 5 – אופי',
  'creator-6': '🏷️ שלב 6 – שם וסגנון',
  'hero-made': '🎉 גיבור נוצר',
  'story-open': '📖 פתחו סיפור',
  'story-made': '📚 ספר נוצר',
};

export interface FunnelRow {
  step: string;
  users: number;
  /** % of the users who opened the app. */
  ofAll: number;
  /** % lost since the step before (0 for the first step). */
  drop: number;
}

/** Percentages for the chart + the step that loses the most users (pure, tested). */
export function funnelRows(steps: readonly { step: string; users: number }[]): { rows: FunnelRow[]; worst: string | null } {
  const top = Math.max(1, steps[0]?.users ?? 0);
  const rows = steps.map((s, i) => {
    const before = i > 0 ? steps[i - 1].users : s.users;
    return {
      step: s.step,
      users: s.users,
      ofAll: Math.round((s.users / top) * 100),
      // The story steps start a new path (from the hero card) – no "drop" between hero-made and story-open.
      drop: i === 0 || s.step === 'story-open' || before === 0 ? 0 : Math.max(0, Math.round(((before - s.users) / before) * 100)),
    };
  });
  const worst = rows.reduce<FunnelRow | null>((w, r) => (r.drop > 0 && (!w || r.drop > w.drop) ? r : w), null);
  return { rows, worst: worst?.step ?? null };
}

/* ---------- 📣 where new users came from (SourcesChart) ---------- */

/** Hebrew names of the sources the app itself adds (services/share.ts); the owner's own names are shown as they are. */
export const SOURCE_LABELS: Record<string, string> = {
  'share-hero': '📤 שיתוף גיבור',
  'share-book': '📤 שיתוף ספר',
  'share-coloring': '📤 שיתוף דף צביעה',
};

export interface SourceRow {
  /** '' = came without a marked link (typed the address, the Play store, an old link). */
  source: string;
  label: string;
  users: number;
  /** % of all new users in the range. */
  percent: number;
}

/** The sources (most first) + "no source" for the rest of the new users (pure, tested). */
export function sourceRows(newUsers: number, sources: readonly { source: string; users: number }[]): SourceRow[] {
  const marked = sources.reduce((sum, s) => sum + s.users, 0);
  const total = Math.max(newUsers, marked, 1);
  const rows = sources.map((s) => ({ source: s.source, label: SOURCE_LABELS[s.source] ?? `🔗 ${s.source}`, users: s.users, percent: Math.round((s.users / total) * 100) }));
  const rest = newUsers - marked;
  if (rest > 0) rows.push({ source: '', label: '❓ בלי קישור מסומן', users: rest, percent: Math.round((rest / total) * 100) });
  return rows;
}

/* ---------- 🛒 purchases (PurchasesPanel) ---------- */

/** The prices decided for the packs (₪, before Google's 15% and VAT) – for an ESTIMATE only; Play Console is the truth. */
export const PACK_PRICES: Record<string, number> = { credits_5: 4.9, credits_12: 9.9, credits_25: 17.9, credits_50: 29.9 };

export interface PurchaseTotals {
  count: number;
  credits: number;
  /** Estimated ₪ paid by parents (list price). */
  gross: number;
  /** Estimated ₪ left after VAT (18%) and Google's 15%. */
  net: number;
  tests: number;
}

/** Totals of real purchases (test purchases counted apart), optionally since a date. Pure, tested. */
export function purchaseTotals(rows: readonly { product_id: string; credits: number; test: boolean; created_at: string }[], since?: Date): PurchaseTotals {
  const inRange = rows.filter((r) => !since || new Date(r.created_at) >= since);
  const real = inRange.filter((r) => !r.test);
  const gross = real.reduce((sum, r) => sum + (PACK_PRICES[r.product_id] ?? 0), 0);
  return {
    count: real.length,
    credits: real.reduce((sum, r) => sum + r.credits, 0),
    gross: Math.round(gross * 100) / 100,
    net: Math.round((gross / 1.18) * 0.85 * 100) / 100,
    tests: inRange.length - real.length,
  };
}

/** % of duels won (0 with no duels). */
export const winShare = (e: { duels: number; wins: number }) => (e.duels > 0 ? Math.round((e.wins / e.duels) * 100) : 0);

/**
 * 🏛️ The owner's view of the race (kids never see a ranking): approved heroes, those with enough duels first – ordered
 * exactly like the server's pickWinner (win share → more duels → sent first) – then the rest by duels.
 */
export function hallRanking<T extends { status: string; duels: number; wins: number; submitted_at: string }>(entries: readonly T[], minDuels: number): T[] {
  const share = (e: T) => (e.duels > 0 ? e.wins / e.duels : 0);
  const ok = (e: T) => e.duels >= minDuels;
  return entries
    .filter((e) => e.status === 'approved')
    .sort(
      (a, b) =>
        Number(ok(b)) - Number(ok(a)) ||
        (ok(a) && ok(b) ? share(b) - share(a) || b.duels - a.duels || Date.parse(a.submitted_at) - Date.parse(b.submitted_at) : b.duels - a.duels),
    );
}

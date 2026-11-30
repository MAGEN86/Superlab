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
};

export const kindLabel = (kind: string) => KIND_LABELS[kind] ?? { emoji: '•', label: kind };

export type ActivityFilter = 'all' | 'creations' | 'ai' | 'access';

export const ACTIVITY_FILTERS: readonly { id: ActivityFilter; emoji: string; label: string }[] = [
  { id: 'all', emoji: '📜', label: 'הכל' },
  { id: 'creations', emoji: '🦸', label: 'יצירות' },
  { id: 'ai', emoji: '🤖', label: 'שימוש ב-AI' },
  { id: 'access', emoji: '🔐', label: 'כניסות וגישה' },
];

export function matchesFilter(kind: string, filter: ActivityFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'creations') return kind === 'hero' || kind === 'story' || kind === 'coloring';
  if (filter === 'ai') return kind.startsWith('ai-');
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

import { AnimatePresence } from 'framer-motion';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { adminApi, type AdminUser, type AdminUserData } from '../../services/appConfig';
import type { Hero, Story } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { ActivityFeed } from './ActivityFeed';
import { CreditsPanel } from './CreditsPanel';
import { formatDate, timeAgo } from './adminFormat';
import { AccessButton, UserAvatar } from './UserBits';
import { loadScreen } from '../../services/appUpdate';

const StoryBook = lazy(loadScreen(() => import('../StoryStudio/StoryBook').then((m) => ({ default: m.StoryBook }))));

type Section = 'heroes' | 'stories' | 'activity';

interface UserDetailProps {
  user: AdminUser;
  users: readonly AdminUser[];
  isOwner: boolean;
  onBack: () => void;
  onAccessChanged: () => void;
}

/** One user: details, access, their heroes / books / coloring pages and their activity. */
export function UserDetail({ user, users, isOwner, onBack, onAccessChanged }: UserDetailProps) {
  const [section, setSection] = useState<Section>('heroes');
  const [data, setData] = useState<AdminUserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [moreHeroes, setMoreHeroes] = useState(false);
  const [openHero, setOpenHero] = useState<Hero | null>(null);
  const [reading, setReading] = useState<{ story: Story; hero: Hero } | null>(null);

  const load = useCallback(
    async (offset = 0) => {
      setLoading(true);
      setFailed(false);
      try {
        const next = await adminApi.user(user.id, offset);
        setData((prev) => (offset && prev ? { ...next, heroes: [...prev.heroes, ...next.heroes] } : next));
        setMoreHeroes(next.heroes.length === 24);
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
      }
    },
    [user.id],
  );

  useEffect(() => {
    // Initial fetch from the server (state is set when the response arrives).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const heroes = data?.heroes.map((h) => h.data) ?? [];
  const heroById = new Map(heroes.map((h) => [h.id, h]));
  const coloringIds = new Set(data?.coloring.map((c) => c.hero_id));

  const openStory = async (id: string, heroId: string) => {
    const hero = heroById.get(heroId);
    if (!hero) return;
    try {
      const { story } = await adminApi.story(id);
      setReading({ story, hero });
    } catch {
      setFailed(true);
    }
  };

  if (reading) {
    return (
      <Suspense fallback={<LoaderCircle className="mx-auto size-10 animate-spin text-lab-purple" aria-label="טוען" />}>
        <StoryBook story={reading.story} hero={reading.hero} onBack={() => setReading(null)} />
      </Suspense>
    );
  }

  const tabs: { id: Section; label: string }[] = [
    { id: 'heroes', label: `🦸 גיבורים (${user.heroes})` },
    { id: 'stories', label: `📖 ספרים (${user.stories})` },
    { id: 'activity', label: '📜 פעילות' },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Button3D variant="white" onClick={onBack} className="self-start">
        <ArrowRight className="size-6" aria-hidden />
        כל המשתמשים
      </Button3D>

      <section className="card-comic flex flex-wrap items-center gap-4 p-5">
        <UserAvatar user={user} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="font-display truncate text-2xl font-black" dir="auto">{user.name || 'ללא שם'}</h2>
          <p className="truncate text-lab-ink/70" dir="ltr">
            {user.email}
          </p>
        </div>
        {!isOwner && <AccessButton user={user} onChanged={onAccessChanged} />}
        <p className="w-full text-sm text-lab-ink/60">
          📅 הצטרפות: {formatDate(user.created_at)} · 🕒 פעילות אחרונה: {timeAgo(user.last_active ?? user.last_sign_in_at)} · 🎨 ציורים היום:{' '}
          {user.images_today} · 🤖 בקשות AI השבוע: {user.ai_week} · 🖍️ דפי צביעה: {user.coloring}
        </p>
      </section>

      <CreditsPanel user={user} isMe={isOwner} onChanged={onAccessChanged} />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="מה להציג">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={section === t.id}
            onClick={() => setSection(t.id)}
            className={`min-h-12 rounded-2xl border-[3px] border-lab-ink px-4 text-lg font-bold ${section === t.id ? 'bg-lab-yellow' : 'bg-white'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {failed && <p className="rounded-2xl bg-red-100 p-3 font-bold text-red-700">😕 לא הצלחנו לטעון. נסו שוב.</p>}

      {section === 'heroes' && (
        <>
          {!loading && heroes.length === 0 && <p className="p-4 text-center text-lab-ink/60">עוד אין גיבורים.</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {heroes.map((hero) => (
              <button
                key={hero.id}
                type="button"
                onClick={() => setOpenHero(hero)}
                className="card-comic flex flex-col gap-2 p-2 text-start hover:-translate-y-0.5"
                aria-label={`להציג את ${hero.name}`}
              >
                <img src={hero.imageUrl} alt="" loading="lazy" className="aspect-square w-full rounded-2xl object-cover" />
                <span className="font-display truncate px-1 text-lg font-black">{hero.name}</span>
                <span className="truncate px-1 text-sm text-lab-ink/70">
                  {hero.animals.map((a) => `${a.emoji} ${a.nameHe}`).join(' + ')}
                  {coloringIds.has(hero.id) ? ' · 🖍️' : ''}
                </span>
              </button>
            ))}
          </div>
          {moreHeroes && !loading && (
            <Button3D variant="white" onClick={() => void load(heroes.length)} className="self-center">
              ⬇️ עוד גיבורים
            </Button3D>
          )}
        </>
      )}

      {section === 'stories' && (
        <ul className="card-comic divide-y-2 divide-lab-ink/10 p-0">
          {data?.stories.length === 0 && <li className="p-4 text-center text-lab-ink/60">עוד אין ספרים.</li>}
          {data?.stories.map((s) => {
            const hero = heroById.get(s.hero_id);
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="text-2xl" aria-hidden>
                  📖
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{s.title || 'ספר ללא שם'}</span>
                  <span className="text-sm text-lab-ink/60">
                    {hero ? `${hero.name} · ` : ''}
                    {formatDate(s.updated_at)}
                  </span>
                </span>
                <Button3D variant="sky" onClick={() => void openStory(s.id, s.hero_id)} disabled={!hero}>
                  👀 לקרוא
                </Button3D>
              </li>
            );
          })}
        </ul>
      )}

      {section === 'activity' && <ActivityFeed userId={user.id} users={users} />}

      {loading && section !== 'activity' && (
        <p className="flex justify-center p-3" aria-label="טוען">
          <LoaderCircle className="size-8 animate-spin text-lab-purple" aria-hidden />
        </p>
      )}

      <AnimatePresence>
        {openHero && <HeroPreview hero={openHero} userId={user.id} hasColoring={coloringIds.has(openHero.id)} onClose={() => setOpenHero(null)} />}
      </AnimatePresence>
    </div>
  );
}

/** Big picture of one hero + its coloring page (if the child made one). */
function HeroPreview({ hero, userId, hasColoring, onClose }: { hero: Hero; userId: string; hasColoring: boolean; onClose: () => void }) {
  const [coloring, setColoring] = useState<string | null>(null);
  const [showColoring, setShowColoring] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleColoring = async () => {
    if (!showColoring && !coloring) {
      try {
        setColoring((await adminApi.coloring(userId, hero.id)).url);
      } catch {
        return;
      }
    }
    setShowColoring((v) => !v);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-lab-ink/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={hero.name}
        className="card-comic flex max-h-full w-full max-w-xl flex-col gap-3 overflow-auto p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-display text-center text-3xl font-black">{hero.name}</h3>
        <img
          src={showColoring && coloring ? coloring : hero.imageUrl}
          alt={showColoring ? `דף צביעה של ${hero.name}` : hero.name}
          className="w-full rounded-2xl border-[3px] border-lab-ink bg-white object-contain"
        />
        <p className="text-center text-lab-ink/80">
          {hero.animals.map((a) => `${a.emoji} ${a.nameHe}`).join(' + ')}
          {hero.powers.length > 0 && ` · ⚡ ${hero.powers.join(', ')}`}
          {hero.outfit.length > 0 && ` · 🎒 ${hero.outfit.join(', ')}`}
          {hero.personality && ` · 😄 ${hero.personality}`}
        </p>
        {hero.description && <p className="text-center text-sm text-lab-ink/70">{hero.description}</p>}
        <div className="flex flex-wrap justify-center gap-2">
          {hasColoring && (
            <Button3D variant="yellow" onClick={() => void toggleColoring()}>
              {showColoring ? '🎨 התמונה הצבעונית' : '🖍️ דף הצביעה'}
            </Button3D>
          )}
          <Button3D variant="white" onClick={onClose}>
            ✖️ סגירה
          </Button3D>
        </div>
      </div>
    </div>
  );
}

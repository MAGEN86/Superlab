import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useT } from '../../hooks/useLang';
import { hallSnapshot, HallError, loadHall, submitToHall, subscribeHall } from '../../services/hall';
import { playSound } from '../../services/sound';
import type { HallEntry, HallMine } from '../../types/hall';
import type { Hero } from '../../types/hero';
import type { KidProfile } from '../../types/profile';
import { Button3D } from '../ui/Button3D';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { HallHeroPicker } from './HallHeroPicker';
import { HallHeroView } from './HallHeroView';

interface HallOfHeroesProps {
  /** The child's gallery (to pick a hero to show). */
  heroes: readonly Hero[];
  profile: KidProfile;
  /** Opens "🧑‍🔬 my profile" (a nickname is needed before a hero can be shown). */
  onEditProfile: () => void;
  onCreateHero: () => void;
  onBack: () => void;
  /** Came from a hero's card ("🏛️ show in the hall"): that hero is offered right away (after a nickname, if needed). */
  initialHero?: Hero;
}

/** A hall hero on the wall: the picture, its name and the inventor's nickname. A tap shows it big. */
function HallTile({ entry, onOpen, delay }: { entry: HallEntry; onOpen: () => void; delay: number }) {
  const t = useT();
  return (
    <motion.button
      type="button"
      onClick={onOpen}
      initial={{ y: 16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay }}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.95 }}
      className={`card-comic relative flex h-full w-full min-w-0 flex-col gap-2 p-2 sm:p-3 ${entry.mine ? 'ring-4 ring-amber-300' : ''}`}
      aria-label={t('hall.open', { name: entry.hero.name })}
    >
      <img src={entry.picture} alt="" loading="lazy" className="aspect-square w-full rounded-2xl bg-lab-mist object-cover" />
      <span className="font-display text-base leading-tight font-black text-balance break-words sm:text-xl">{entry.hero.name}</span>
      <span className="truncate text-xs font-bold text-lab-ink/70 sm:text-sm">
        {entry.emoji} {entry.nickname}
      </span>
      {entry.mine && (
        <span className="absolute -top-2 -end-2 rounded-full border-2 border-lab-ink bg-amber-300 px-2 py-0.5 text-xs font-black shadow-[0_2px_0_#1e1b4b]">
          ⭐ {t('hall.yours')}
        </span>
      )}
    </motion.button>
  );
}

/** "My hero in the hall": what happened to the hero the child sent this week + the button to show / change one. */
function MyHallHero({ mine, heroes, onAdd }: { mine: HallMine | null; heroes: readonly Hero[]; onAdd: () => void }) {
  const t = useT();
  const picture = mine ? (heroes.find((h) => h.id === mine.heroId)?.imageUrl ?? mine.picture) : null;
  const name = mine?.hero.name ?? '';
  const text = !mine
    ? t('hall.myNone')
    : mine.status === 'pending'
      ? t('hall.myPending', { name })
      : mine.status === 'approved'
        ? t('hall.myApproved', { name })
        : mine.status === 'rejected'
          ? t('hall.myRejected', { name })
          : t('hall.myRemoved');
  return (
    <section className="card-comic flex flex-wrap items-center gap-3 border-amber-400 bg-gradient-to-br from-amber-50 to-white p-3 text-start sm:flex-nowrap sm:p-4" aria-labelledby="hall-mine">
      {picture ? (
        <img src={picture} alt="" className="size-16 shrink-0 rounded-2xl border-[3px] border-lab-ink object-cover sm:size-28" />
      ) : (
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl border-[3px] border-dashed border-lab-ink/40 text-4xl sm:size-28 sm:text-5xl" aria-hidden>
          🦸
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 id="hall-mine" className="font-display text-lg font-black sm:text-xl">
          {t('hall.myTitle')}
        </h3>
        <p className="text-sm font-semibold text-balance sm:text-lg" role="status">
          {text}
        </p>
      </div>
      {mine?.status !== 'removed' && (
        <Button3D variant={mine ? 'white' : 'green'} size="lg" onClick={onAdd} className="shrink-0 max-sm:w-full">
          <span aria-hidden>{mine ? '🔄' : '➕'}</span> {mine ? t('hall.replace') : t('hall.add')}
        </Button3D>
      )}
    </section>
  );
}

/**
 * 🏛️ The Hall of Heroes: heroes from every lab this week (approved by the owner), in a random order. The child sees
 * their own hero's state, can show / change their hero right here (a picker of their gallery), and can tap any
 * hero to see it big (with arrows to go through the hall).
 */
export function HallOfHeroes({ heroes, profile, onEditProfile, onCreateHero, onBack, initialHero }: HallOfHeroesProps) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const hall = useSyncExternalStore(subscribeHall, hallSnapshot);
  const [loading, setLoading] = useState(!hall);
  const [failed, setFailed] = useState(false);
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<Hero | null>(null);
  /** The card's hero, offered as soon as the child has a nickname (the profile may be filled in first). */
  const [waiting, setWaiting] = useState<Hero | null>(initialHero ?? null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [needName, setNeedName] = useState(Boolean(initialHero && !profile.name?.trim()));
  const offered = chosen ?? (waiting && profile.name?.trim() ? waiting : null);

  const load = useCallback(
    () =>
      loadHall().then(
        () => {
          setFailed(false);
          setLoading(false);
        },
        () => {
          setFailed(true);
          setLoading(false);
        },
      ),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  // The picker and the hall each start at the top (the picker opens from the middle of the hall).
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [picking]);

  const startAdd = () => {
    setMessage(null);
    if (!profile.name?.trim()) setNeedName(true);
    else setPicking(true);
  };

  const send = async (hero: Hero) => {
    setChosen(null);
    setWaiting(null);
    setPicking(false);
    setSending(true);
    setMessage(null);
    try {
      const status = await submitToHall(hero, profile);
      playSound(status === 'approved' ? 'fanfare' : 'whoosh');
      setMessage(status === 'approved' ? t('hall.sentApproved') : t('hall.sentPending'));
    } catch (error) {
      const code = error instanceof HallError ? error.code : 'busy';
      if (code === 'nickname') setNeedName(true);
      else setMessage(code === 'picture' ? t('hall.errorPicture') : code === 'removed' ? t('hall.errorRemoved') : t('hall.errorBusy'));
    } finally {
      setSending(false);
    }
  };

  const confirm = (
    <AnimatePresence>
      {offered && (
        <ConfirmDialog
          emoji="🏛️"
          title={t('hall.confirmTitle', { name: offered.name })}
          text={t('hall.confirmText', { who: `${profile.emoji ?? '🧑‍🔬'} ${profile.name ?? ''}` })}
          options={[{ label: t('hall.confirmYes'), variant: 'green', onClick: () => void send(offered) }]}
          onCancel={() => {
            setChosen(null);
            setWaiting(null);
          }}
        />
      )}
    </AnimatePresence>
  );

  if (picking) {
    return (
      <>
        <HallHeroPicker
          heroes={heroes}
          replacing={Boolean(hall?.mine && hall.mine.status !== 'rejected')}
          currentHeroId={hall?.mine && hall.mine.status !== 'rejected' ? hall.mine.heroId : undefined}
          onPick={(hero) => setChosen(hero)}
          onCreateHero={onCreateHero}
          onBack={() => setPicking(false)}
        />
        {confirm}
      </>
    );
  }

  const entries = hall?.entries ?? [];

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <Button3D variant="white" onClick={onBack} className="self-start">
        <ArrowRight className="size-6 ltr:-scale-x-100" aria-hidden />
        {t('hall.back')}
      </Button3D>

      {/* The hall's gate: royal red and gold. */}
      <header className="relative overflow-hidden rounded-[2rem] border-4 border-amber-300 bg-gradient-to-br from-rose-600 via-red-700 to-rose-900 px-4 py-3 text-center text-white shadow-[0_6px_0_var(--color-lab-ink),0_0_30px_rgb(251_191_36_/_0.45)] sm:py-6">
        <motion.span
          aria-hidden
          className="inline-block text-4xl sm:text-6xl"
          animate={reduceMotion ? undefined : { y: [0, -5, 0], rotate: [0, -6, 6, 0] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        >
          👑
        </motion.span>
        <h2 className="font-display text-3xl font-black whitespace-nowrap text-amber-100 [text-shadow:0_3px_0_#1e1b4b] sm:text-5xl">{t('hall.title')}</h2>
        <p className="mx-auto mt-1 max-w-xl text-sm font-semibold text-balance text-rose-50 sm:mt-2 sm:text-lg">{t('hall.subtitle')}</p>
        <p className="mt-2 inline-block rounded-full bg-black/25 px-3 py-0.5 text-xs font-bold text-amber-100 sm:px-4 sm:py-1 sm:text-base">{t('hall.week')}</p>
        {hall?.demo && <p className="mt-1 text-xs font-bold text-amber-200 sm:text-sm">{t('hall.demo')}</p>}
      </header>

      <MyHallHero mine={hall?.mine ?? null} heroes={heroes} onAdd={startAdd} />

      {(sending || message) && (
        <p role="status" className="rounded-2xl border-[3px] border-lab-ink bg-white p-3 text-center text-lg font-bold">
          {sending ? t('hall.sending') : message}
        </p>
      )}

      {loading ? (
        <p className="py-12 text-center text-xl font-bold" role="status">
          <span className="me-2 inline-block animate-bounce" aria-hidden>
            🏛️
          </span>
          {t('hall.loading')}
        </p>
      ) : failed && !hall ? (
        <div className="card-comic mx-auto flex max-w-lg flex-col items-center gap-4 p-6 text-center">
          <p role="alert" className="text-lg font-bold">
            {t('hall.loadFailed')}
          </p>
          <Button3D variant="sky" onClick={() => void load()}>
            {t('hall.retry')}
          </Button3D>
        </div>
      ) : entries.length === 0 ? (
        <div className="card-comic mx-auto flex max-w-lg flex-col items-center gap-3 p-8 text-center">
          <span className="text-7xl" aria-hidden>
            🏛️
          </span>
          <p className="text-lg font-bold text-balance">{t('hall.empty')}</p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {entries.map((entry, i) => (
            <li key={entry.id}>
              <HallTile entry={entry} delay={reduceMotion ? 0 : Math.min(i, 12) * 0.04} onOpen={() => setOpen(i)} />
            </li>
          ))}
        </ul>
      )}

      {confirm}
      <AnimatePresence>
        {open !== null && entries[open] && <HallHeroView entries={entries} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
      </AnimatePresence>
      <AnimatePresence>
        {needName && (
          <ConfirmDialog
            emoji="🧑‍🔬"
            title={t('hall.pickName')}
            text={t('hall.needName')}
            options={[
              {
                label: t('hall.pickName'),
                variant: 'purple',
                onClick: () => {
                  setNeedName(false);
                  onEditProfile();
                },
              },
            ]}
            onCancel={() => {
              setNeedName(false);
              setWaiting(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

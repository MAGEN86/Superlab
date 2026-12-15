import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useBackLayer } from '../../hooks/useBackLayer';
import { useLang, useT } from '../../hooks/useLang';
import { animalName } from '../../i18n/options';
import { hallSnapshot, HallError, hallWeekEnds, inventorOf, loadHall, submitToHall, subscribeHall } from '../../services/hall';
import { unlockHallVoice } from '../../services/hallVoice';
import { playSound } from '../../services/sound';
import type { HallChampion, HallEntry, HallMine } from '../../types/hall';
import type { Hero } from '../../types/hero';
import type { KidProfile } from '../../types/profile';
import { Button3D } from '../ui/Button3D';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { HallDuel } from './HallDuel';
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
        {inventorOf(entry, t)}
      </span>
      {entry.mine && (
        <span className="absolute -top-2 -end-2 rounded-full border-2 border-lab-ink bg-amber-300 px-2 py-0.5 text-xs font-black shadow-[0_2px_0_#1e1b4b]">
          ⭐ {t('hall.yours')}
        </span>
      )}
    </motion.button>
  );
}

/** The champion as a hall entry (the big view shows entries). */
const championEntry = (c: HallChampion): HallEntry => ({ id: `champion-${c.week}`, hero: c.hero, nickname: c.nickname, emoji: c.emoji, picture: c.picture, mine: c.mine, house: c.house });

/**
 * 👑 Last week's hero of the hall (the owner approved it) – at the top of the hall all this week: a gold podium card
 * with the crowned picture (a tap shows it big), the name, the animals, the inventor and how often it won.
 */
function HallChampionCard({ champion, onOpen }: { champion: HallChampion; onOpen: () => void }) {
  const t = useT();
  const lang = useLang();
  const reduceMotion = useReducedMotion();
  const { hero } = champion;
  const share = Math.round((champion.wins / Math.max(1, champion.duels)) * 100);
  return (
    <motion.section
      aria-labelledby="hall-champion"
      initial={reduceMotion ? { opacity: 0 } : { y: 18, opacity: 0, scale: 0.97 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      className="relative overflow-hidden rounded-[2rem] border-4 border-amber-300 bg-gradient-to-br from-amber-200 via-yellow-100 to-amber-300 p-3 shadow-[0_6px_0_var(--color-lab-ink),0_0_28px_rgb(251_191_36_/_0.55)] sm:p-5"
    >
      {/* slow gold rays behind it all */}
      {!reduceMotion && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[160%] -translate-x-1/2 -translate-y-1/2 opacity-60"
          style={{ background: 'repeating-conic-gradient(from 0deg, rgb(255 255 255 / 0.55) 0deg 6deg, transparent 6deg 20deg)' }}
          animate={{ rotate: 360 }}
          transition={{ duration: 60, ease: 'linear', repeat: Infinity }}
        />
      )}
      <h2 id="hall-champion" className="relative mb-2 text-center font-display text-xl font-black text-balance text-lab-ink sm:mb-4 sm:text-3xl">
        👑 {t('hall.championTitle')}
      </h2>
      <div className="relative mx-auto grid w-full max-w-2xl grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 sm:gap-6">
        <button
          type="button"
          onClick={onOpen}
          aria-label={t('hall.openChampion', { name: hero.name })}
          className="relative mt-4 sm:mt-6"
        >
          <img
            src={champion.picture}
            alt=""
            className="aspect-square w-full rounded-2xl border-4 border-amber-400 bg-white object-cover shadow-[0_4px_0_#1e1b4b]"
          />
          <motion.span
            aria-hidden
            className="absolute -top-6 left-1/2 -translate-x-1/2 text-4xl drop-shadow-[0_3px_0_#1e1b4b] sm:-top-9 sm:text-6xl"
            animate={reduceMotion ? undefined : { y: [0, -4, 0], rotate: [-6, 6, -6] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          >
            👑
          </motion.span>
        </button>
        <div className="flex min-w-0 flex-col gap-1 text-start sm:gap-2">
          <p className="font-display text-2xl leading-tight font-black text-balance break-words sm:text-4xl">{hero.name}</p>
          <p className="text-sm font-bold text-lab-ink/75 sm:text-lg">
            {hero.animals[0].emoji} {animalName(hero.animals[0], lang)} ➕ {hero.animals[1].emoji} {animalName(hero.animals[1], lang)}
          </p>
          <p className="text-sm font-bold sm:text-lg">{t('hall.by', { who: inventorOf(champion, t) })}</p>
          {/* a winner set by hand may have no duels yet – no "0%" then */}
          {champion.duels > 0 && (
            <p className="w-fit rounded-full border-2 border-lab-ink bg-white px-3 py-0.5 text-sm font-black whitespace-nowrap sm:text-base">
              {t('hall.championWon', { share })}
            </p>
          )}
        </div>
      </div>
      {champion.mine && (
        <p role="status" className="relative mt-3 rounded-2xl border-[3px] border-lab-ink bg-white p-2 text-center text-base font-black text-balance sm:mt-4 sm:text-lg">
          {champion.credits ? t('hall.championMineCredits', { credits: champion.credits }) : t('hall.championMine')}
        </p>
      )}
    </motion.section>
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
        {mine?.status === 'approved' && Boolean(mine.duels) && (
          <p className="text-sm font-black text-rose-700 sm:text-lg">{t('hall.myStats', { duels: mine.duels ?? 0, wins: mine.wins ?? 0 })}</p>
        )}
      </div>
      {mine?.status !== 'removed' && (
        <Button3D variant={mine ? 'white' : 'green'} size="lg" onClick={onAdd} className="shrink-0 max-sm:w-full">
          <span aria-hidden>{mine ? '🔄' : '➕'}</span> {mine ? t('hall.replace') : t('hall.add')}
        </Button3D>
      )}
    </section>
  );
}

/** "⏰ the contest closes in …" – the time left to this week's close (Friday 12:00 Israel time), redone every minute. */
function useClosesIn(): string {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const hours = Math.floor((hallWeekEnds(now) - now) / 3_600_000);
  if (hours >= 48) return t('hall.endsDays', { days: Math.floor(hours / 24) });
  if (hours >= 24) return t('hall.endsDay');
  if (hours >= 2) return t('hall.endsHours', { hours });
  return t('hall.endsSoon');
}

/** A gold pillar on the side of the hall's gate (bigger screens). */
function Pillar({ side }: { side: 'start' | 'end' }) {
  return (
    <span aria-hidden className={`absolute inset-y-3 hidden w-7 flex-col items-center sm:flex ${side === 'start' ? 'start-4' : 'end-4'}`}>
      <span className="h-3 w-9 rounded-sm border-2 border-lab-ink/60 bg-gradient-to-b from-amber-100 to-amber-400" />
      <span className="w-full flex-1 border-x-2 border-lab-ink/40 bg-[repeating-linear-gradient(90deg,#fde68a_0_4px,#f59e0b_4px_7px)] opacity-90" />
      <span className="h-3 w-9 rounded-sm border-2 border-lab-ink/60 bg-gradient-to-b from-amber-400 to-amber-600" />
    </span>
  );
}

/**
 * 🏛️ The hall's gate: royal red with turning golden light, gold pillars, a glowing crown – and what the hall is: a weekly
 * contest (show a hero → kids pick in duels → a new Hall Hero every week) with the time left this week.
 */
function HallGate({ demo }: { demo: boolean }) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const closesIn = useClosesIn();
  const steps = [
    { emoji: '🦸', text: t('hall.step1') },
    { emoji: '⚔️', text: t('hall.step2') },
    { emoji: '👑', text: t('hall.step3') },
  ];
  return (
    <header className="relative isolate overflow-hidden rounded-[2rem] border-4 border-amber-300 bg-gradient-to-b from-rose-600 via-red-700 to-rose-950 px-3 pt-3 pb-4 text-center text-white shadow-[0_6px_0_var(--color-lab-ink),0_0_30px_rgb(251_191_36_/_0.45)] sm:px-16 sm:pt-5 sm:pb-6">
      {/* turning golden light behind the crown */}
      <motion.span
        aria-hidden
        className="absolute top-[-55%] left-1/2 -z-10 aspect-square w-[160%] -translate-x-1/2 sm:w-[110%]"
        style={{
          background: 'repeating-conic-gradient(from 0deg, rgb(253 224 71 / 0.16) 0deg 8deg, transparent 8deg 20deg)',
          maskImage: 'radial-gradient(circle, black 15%, transparent 60%)',
          WebkitMaskImage: 'radial-gradient(circle, black 15%, transparent 60%)',
        }}
        animate={reduceMotion ? undefined : { rotate: 360 }}
        transition={{ duration: 60, ease: 'linear', repeat: Infinity }}
      />
      {/* a thin gold frame inside the border */}
      <span aria-hidden className="pointer-events-none absolute inset-1.5 -z-10 rounded-[1.6rem] border-2 border-amber-200/50" />
      <Pillar side="start" />
      <Pillar side="end" />
      {!reduceMotion &&
        ['top-4 start-[22%]', 'top-10 end-[20%]', 'top-[46%] start-[12%]', 'bottom-16 end-[13%]'].map((spot, i) => (
          <motion.span
            key={spot}
            aria-hidden
            className={`absolute text-sm text-amber-200 sm:text-xl ${spot}`}
            animate={{ opacity: [0, 1, 0], scale: [0.6, 1.1, 0.6] }}
            transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.55 }}
          >
            ✦
          </motion.span>
        ))}

      <motion.span
        aria-hidden
        className="inline-block text-4xl drop-shadow-[0_0_14px_rgb(253_224_71_/_0.9)] sm:text-6xl"
        animate={reduceMotion ? undefined : { y: [0, -5, 0], rotate: [0, -6, 6, 0] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        👑
      </motion.span>
      <h2 className="font-display text-3xl font-black whitespace-nowrap text-amber-100 [text-shadow:0_3px_0_#1e1b4b] sm:text-5xl">{t('hall.title')}</h2>
      <p className="mx-auto mt-1 max-w-xl text-base font-black text-balance text-amber-50 sm:mt-2 sm:text-xl">{t('hall.subtitle')}</p>

      {/* how the contest works – three steps */}
      <ol className="mx-auto mt-3 grid max-w-2xl grid-cols-3 gap-1.5 sm:mt-4 sm:gap-3">
        {steps.map((step, i) => (
          <li
            key={step.emoji}
            className="relative flex flex-col items-center gap-0.5 rounded-2xl border-2 border-amber-300/80 bg-black/25 px-1 pt-3 pb-1.5 sm:gap-1 sm:px-2 sm:pt-4 sm:pb-2"
          >
            <span className="absolute -top-2.5 grid size-5 place-items-center rounded-full border-2 border-lab-ink bg-amber-300 text-[0.7rem] font-black text-lab-ink sm:size-7 sm:text-sm">
              {i + 1}
            </span>
            <span aria-hidden className="text-2xl sm:text-3xl">
              {step.emoji}
            </span>
            <span className="text-xs leading-tight font-bold text-balance text-amber-50 sm:text-base">{step.text}</span>
          </li>
        ))}
      </ol>

      <p className="mt-3 inline-flex flex-wrap items-center justify-center gap-x-2 rounded-full border-2 border-amber-300/70 bg-black/30 px-3 py-1 text-sm font-black text-amber-100 sm:mt-4 sm:px-5 sm:text-lg">
        <span>{closesIn}</span>
        <span className="text-xs font-bold text-amber-200/80 sm:text-sm">· {t('hall.week')}</span>
      </p>
      {demo && <p className="mt-1 text-xs font-bold text-amber-200 sm:text-sm">{t('hall.demo')}</p>}
    </header>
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
  const [dueling, setDueling] = useState(false);
  const [chosen, setChosen] = useState<Hero | null>(null);
  /** The card's hero, offered as soon as the child has a nickname (the profile may be filled in first). */
  const [waiting, setWaiting] = useState<Hero | null>(initialHero ?? null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  /** 👑 last week's hero, big */
  const [championOpen, setChampionOpen] = useState(false);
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
  // Back on the screen (the phone app returns from the background): the hall again, so "my hero" turns from
  // "waiting" to "in the hall" without leaving the hall.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);
  // The phone's back button closes what is open inside the hall first (it used to leave the whole hall).
  useBackLayer(picking, () => setPicking(false));
  useBackLayer(dueling, () => {
    setDueling(false);
    void load(); // "my hero" may have new duels / wins
  });
  useBackLayer(open !== null, () => setOpen(null));
  useBackLayer(championOpen, () => setChampionOpen(false));
  // The picker and the hall each start at the top (the picker opens from the middle of the hall).
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [picking, dueling]);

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

  if (dueling) {
    return (
      <HallDuel
        onBack={() => {
          setDueling(false);
          // "My hero" may have new duels / wins.
          void load();
        }}
      />
    );
  }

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
  const canDuel = entries.filter((e) => !e.mine).length >= 2;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <Button3D variant="white" onClick={onBack} className="self-start">
        <ArrowRight className="size-6 ltr:-scale-x-100" aria-hidden />
        {t('hall.back')}
      </Button3D>

      <HallGate demo={Boolean(hall?.demo)} />

      {hall?.champion && <HallChampionCard champion={hall.champion} onOpen={() => setChampionOpen(true)} />}

      {canDuel && (
        <div className="flex flex-col items-center gap-1 text-center">
          <Button3D
            variant="pink"
            size="lg"
            onClick={() => {
              playSound('pop');
              unlockHallVoice(); // inside the tap – phones allow פרופסור ינשופי's voice then
              setDueling(true);
            }}
            className="w-full max-w-md border-amber-300! bg-gradient-to-br from-rose-500 via-red-600 to-rose-800 text-2xl text-amber-50 ring-2 ring-lab-ink [text-shadow:0_2px_0_#1e1b4b] sm:text-3xl"
          >
            {t('hall.duelButton')}
          </Button3D>
          <p className="text-sm font-bold text-lab-ink/70 sm:text-base">{t('hall.duelHint')}</p>
        </div>
      )}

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
        {championOpen && hall?.champion && (
          <HallHeroView entries={[championEntry(hall.champion)]} index={0} onIndex={() => {}} onClose={() => setChampionOpen(false)} />
        )}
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

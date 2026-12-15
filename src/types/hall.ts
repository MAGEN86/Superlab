import type { Lang } from '../i18n';
import type { AnimalChoice } from './hero';

/**
 * 🏛️ The Hall of Heroes (services/hall.ts): a shared hall where every child may show ONE hero a week. Every entry is
 * approved by the owner first; only approved entries are shown to everyone. The hall keeps its own copy of the hero.
 */

/** What the hall shows of a hero: its name, the two animals, up to 3 powers (Hebrew labels) and its language. */
export interface HallHero {
  name: string;
  animals: [AnimalChoice, AnimalChoice];
  powers: string[];
  lang?: Lang;
}

/** A hero in the hall, as everyone sees it. The child behind it is shown only by nickname + lab emoji. */
export interface HallEntry {
  id: string;
  hero: HallHero;
  nickname: string;
  emoji: string;
  /** The picture's address (the server's cached picture, or the hero's own picture in demo mode). */
  picture: string;
  /** The signed-in child's own entry. */
  mine: boolean;
  /** 🧪 A lab hero (the owner put it in the hall; it never wins) – shown "by פרופסור ינשופי". */
  house?: boolean;
}

/** pending = waiting for the owner, rejected = not this one (another may be sent), removed = taken out for the week. */
export type HallStatus = 'pending' | 'approved' | 'rejected' | 'removed';

/** The child's own entry this week (any status). */
export interface HallMine {
  id: string;
  heroId: string;
  status: HallStatus;
  hero: HallHero;
  /** The hall's picture once approved (null before). */
  picture: string | null;
  /** ⚔️ Counted duels this week and how many of them it won. */
  duels?: number;
  wins?: number;
}

/** ⚔️ A duel the server drew for the child: two hall heroes (never their own) + a battle question's id. */
export interface HallDuel {
  id: string;
  question: string;
  a: HallEntry;
  b: HallEntry;
}

/** The answer to a pick: did it count (the first 20 a day), counted picks left today, the picked hero's win share. */
export interface DuelResult {
  counted: boolean;
  left: number;
  /** % of the picked hero's duels it won (null = too few duels yet). */
  share: number | null;
}

/** 👑 Last week's hero of the hall (the owner approved it): shown at the top of the hall all this week. */
export interface HallChampion {
  /** The week it won (the date of the Friday that week started). */
  week: string;
  hero: HallHero;
  nickname: string;
  emoji: string;
  picture: string;
  duels: number;
  wins: number;
  /** The signed-in child's own hero won. */
  mine: boolean;
  /** Gift credits the owner gave the winner (0 / missing = none, or not decided yet). */
  credits?: number;
  /** A lab hero set as the winner by the owner. */
  house?: boolean;
}

export interface HallState {
  /** The week's key: the date of the Friday (12:00 Israel time) it started. */
  week: string;
  /** Last week's winner (null = none / not approved). */
  champion?: HallChampion | null;
  entries: HallEntry[];
  mine: HallMine | null;
  /** Local development without accounts: a pretend hall made of this device's heroes. */
  demo?: boolean;
}

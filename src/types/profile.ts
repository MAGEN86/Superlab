/**
 * "הפרופיל שלי" – what the child tells the lab about themselves (services/profile.ts). Kept per signed-in user on the
 * device and in the cloud (table `lab_profiles`). Everything is optional: an empty profile = the app as before.
 * No real photo is ever uploaded (Google Play Families): the picture is a lab emoji the child picks.
 */
export type ProfileGender = 'boy' | 'girl';
export type ProfileAge = '4-6' | '7-9' | '10+';

export interface KidProfile {
  /** A nickname (not a full name) – shown in greetings and on the cover of the child's books ("מאת …"). */
  name?: string;
  /** The picture: one of PROFILE_EMOJIS (missing = Google's photo when signed in, else 🧑‍🔬). */
  emoji?: string;
  /** How the lab speaks to the child in Hebrew (missing = the plural "בואו" forms, as before). */
  gender?: ProfileGender;
  /** Reading level of new books (missing = the usual 2–3 sentences a page). */
  age?: ProfileAge;
  /** ISO time of the last change – the newer copy (device / cloud) wins. */
  updatedAt?: string;
}

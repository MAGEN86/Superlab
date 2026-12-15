import type { KidProfile } from '../../types/profile';

interface ProfileAvatarProps {
  profile: KidProfile;
  /** Google's photo of the signed-in user (shown until the child picks an emoji). */
  photoUrl?: string;
  /** Tailwind size + border classes of the round picture. */
  className?: string;
  /** Emoji size class. */
  emojiClass?: string;
  /** 👑 last week's hero of the hall (this week only). `crownClass` = the crown's size. */
  crown?: boolean;
  crownClass?: string;
}

/** The child's picture: the emoji they picked, else Google's photo, else 🧑‍🔬. Decorative – the label says who it is. */
export function ProfileAvatar({ profile, photoUrl, className = 'size-9 border-2 border-white/70', emojiClass = 'text-2xl', crown = false, crownClass = 'text-lg' }: ProfileAvatarProps) {
  const picture =
    !profile.emoji && photoUrl ? (
      <img src={photoUrl} alt="" aria-hidden referrerPolicy="no-referrer" draggable={false} className={`shrink-0 rounded-full object-cover ${className}`} />
    ) : (
      <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full bg-white/15 leading-none ${className} ${emojiClass}`}>
        {profile.emoji ?? '🧑‍🔬'}
      </span>
    );
  if (!crown) return picture;
  // 👑 last week's hero of the hall: a tilted gold crown on the picture (this week only)
  return (
    <span className="relative inline-flex shrink-0">
      {picture}
      <span aria-hidden className={`pointer-events-none absolute -top-[42%] -start-[20%] -rotate-[20deg] leading-none drop-shadow-[0_1px_2px_rgb(0_0_0_/_0.6)] ${crownClass}`}>
        👑
      </span>
    </span>
  );
}

import type { KidProfile } from '../../types/profile';

interface ProfileAvatarProps {
  profile: KidProfile;
  /** Google's photo of the signed-in user (shown until the child picks an emoji). */
  photoUrl?: string;
  /** Tailwind size + border classes of the round picture. */
  className?: string;
  /** Emoji size class. */
  emojiClass?: string;
}

/** The child's picture: the emoji they picked, else Google's photo, else 🧑‍🔬. Decorative – the label says who it is. */
export function ProfileAvatar({ profile, photoUrl, className = 'size-9 border-2 border-white/70', emojiClass = 'text-2xl' }: ProfileAvatarProps) {
  if (!profile.emoji && photoUrl)
    return <img src={photoUrl} alt="" aria-hidden referrerPolicy="no-referrer" draggable={false} className={`shrink-0 rounded-full object-cover ${className}`} />;
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full bg-white/15 leading-none ${className} ${emojiClass}`}>
      {profile.emoji ?? '🧑‍🔬'}
    </span>
  );
}

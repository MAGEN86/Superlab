import type { MessageKey } from './he';

/** English texts – exactly the keys of `he.ts` (a missing or extra key fails the type check). */
export const en: Record<MessageKey, string> = {
  'app.title': 'Superhero Lab',
  'app.description': 'Superhero Lab – fuse two animals into a superhero, then make a card, a story and a video!',
  'app.homeLabel': 'Superhero Lab – to the lab',

  'nav.main': 'Main navigation',
  'nav.lab': 'Lab',
  'nav.gallery': 'Gallery ({count})',
  'nav.backToGallery': 'Back to the gallery',
  'nav.admin': 'Admin page',

  'header.demoMode': '🎭 Demo mode',
  'header.demoModeHint': 'No API keys – everything runs as a demo',
  'sound.mute': 'Mute sounds',
  'sound.unmute': 'Turn sounds on',
  'sound.on': 'Sounds: on',
  'sound.off': 'Sounds: off',

  'lang.switch': 'עברית',
  'lang.switchLabel': 'לעבור לעברית',

  'account.menu': '{name} – menu',
  'account.signOut': 'Sign out',
  'account.privacy': 'Privacy policy',
  'account.delete': 'Delete account',
  'account.signOutTitle': 'Sign out, {name}?',
  'account.signOutText': 'Your heroes and books are saved in your account, waiting for next time.',
  'account.signOutConfirm': '👋 Yes, sign out',
};

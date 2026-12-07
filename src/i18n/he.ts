/**
 * Hebrew texts – the source of truth for every message key. `en.ts` must have exactly the same keys
 * (TypeScript fails the build otherwise). `{name}` marks a value filled in by `t(key, { name })`.
 */
export const he = {
  'app.title': 'מעבדת גיבורי-העל',
  'app.description': 'מעבדת גיבורי-העל – משלבים שתי חיות לגיבור-על, ויוצרים כרטיס, סיפור וסרטון!',
  'app.homeLabel': 'מעבדת גיבורי-העל – למעבדה',

  'nav.main': 'ניווט ראשי',
  'nav.lab': 'מעבדה',
  'nav.gallery': 'גלריה ({count})',
  'nav.backToGallery': 'חזרה לגלריה',
  'nav.admin': 'דף ניהול',

  'header.demoMode': '🎭 מצב הדגמה',
  'header.demoModeHint': 'אין מפתחות API – הכל עובד בהדגמה',
  'sound.mute': 'להשתיק צלילים',
  'sound.unmute': 'להפעיל צלילים',
  'sound.on': 'צלילים: פועלים',
  'sound.off': 'צלילים: כבויים',

  /** The language button shows the OTHER language (the one a tap switches to). */
  'lang.switch': 'English',
  'lang.switchLabel': 'Switch to English',

  'account.menu': '{name} – תפריט',
  'account.signOut': 'התנתקות',
  'account.privacy': 'מדיניות פרטיות',
  'account.delete': 'מחיקת החשבון',
  'account.signOutTitle': 'להתנתק, {name}?',
  'account.signOutText': 'הגיבורים והספרים שמורים בחשבון ומחכים לכניסה הבאה.',
  'account.signOutConfirm': '👋 כן, להתנתק',
} as const;

export type MessageKey = keyof typeof he;

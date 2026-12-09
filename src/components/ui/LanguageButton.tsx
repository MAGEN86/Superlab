import { Languages } from 'lucide-react';
import { FEATURES } from '../../config/features';
import { useAppConfig } from '../../hooks/useAppConfig';
import { useLang, useT } from '../../hooks/useLang';
import { switchLang } from '../../i18n/switchLang';
import { isAdmin } from '../../services/appConfig';

/** Everyone once FEATURES.english is on; until then only the owner and local development. */
function canChooseLanguage(): boolean {
  return FEATURES.english || import.meta.env.DEV || isAdmin();
}

interface LanguageButtonProps {
  /**
   * `header` = the square night-header button (sign-in screen); `menu` = a row in the account menu (next to the
   * privacy policy); `link` = a quiet footer link (signed out / no accounts).
   */
  look?: 'header' | 'menu' | 'link';
  className?: string;
  /** Called on tap, e.g. to close the account menu while the curtain comes down. */
  onSwitch?: () => void;
}

/** 🌐 Switches between Hebrew and English (behind ui/LangCurtain, so the screen never flips in view). It names the OTHER language – the one a tap switches to. */
export function LanguageButton({ look = 'header', className = '', onSwitch }: LanguageButtonProps) {
  const lang = useLang();
  const t = useT();
  useAppConfig(); // the owner is known only once the config arrives
  if (!canChooseLanguage()) return null;

  const other = lang === 'he' ? 'en' : 'he';
  const toggle = () => {
    onSwitch?.();
    switchLang(other);
  };

  if (look === 'menu') {
    return (
      <button type="button" role="menuitem" lang={other} onClick={toggle} className={className}>
        <Languages className="size-6" aria-hidden />
        {t('lang.switch')}
      </button>
    );
  }
  if (look === 'link') {
    return (
      <button
        type="button"
        lang={other}
        onClick={toggle}
        className={`inline-flex min-h-12 items-center gap-1 text-sm font-semibold text-lab-ink/60 underline-offset-4 hover:underline ${className}`}
      >
        <Languages className="size-4" aria-hidden /> {t('lang.switch')}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={toggle}
      lang={other}
      aria-label={t('lang.switchLabel')}
      title={t('lang.switchLabel')}
      className={`size-11 flex-col items-center justify-center gap-0.5 rounded-2xl border-[3px] border-lab-neon/50 bg-white/10 text-white hover:bg-white/20 sm:size-[52px] ${className}`}
    >
      <Languages className="size-5" aria-hidden />
      <span className="text-[11px] font-bold leading-none" aria-hidden>
        {other === 'en' ? 'EN' : 'עב'}
      </span>
    </button>
  );
}

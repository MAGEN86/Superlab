import { Languages } from 'lucide-react';
import { FEATURES } from '../../config/features';
import { useAppConfig } from '../../hooks/useAppConfig';
import { useLang, useT } from '../../hooks/useLang';
import { setLang } from '../../i18n';
import { isAdmin } from '../../services/appConfig';

/** Everyone once FEATURES.english is on; until then only the owner and local development. */
function canChooseLanguage(): boolean {
  return FEATURES.english || import.meta.env.DEV || isAdmin();
}

interface LanguageButtonProps {
  /** `header` = the square night-header button; `menu` = a row in the account menu. */
  look?: 'header' | 'menu';
  className?: string;
}

/** 🌐 Switches between Hebrew and English. It names the OTHER language – the one a tap switches to. */
export function LanguageButton({ look = 'header', className = '' }: LanguageButtonProps) {
  const lang = useLang();
  const t = useT();
  useAppConfig(); // the owner is known only once the config arrives
  if (!canChooseLanguage()) return null;

  const other = lang === 'he' ? 'en' : 'he';
  const toggle = () => setLang(other);

  if (look === 'menu') {
    return (
      <button type="button" role="menuitem" lang={other} onClick={toggle} className={className}>
        <Languages className="size-6" aria-hidden />
        {t('lang.switch')}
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

import { AnimatePresence, motion } from 'framer-motion';
import { LogOut, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { subscribeConfig, wearsCrown } from '../../services/appConfig';
import type { LabUser } from '../../services/auth';
import type { KidProfile } from '../../types/profile';
import { ProfileAvatar } from './ProfileAvatar';
import { useT } from '../../hooks/useLang';
import { useParentGate } from '../../hooks/useParentGate';
import { ConfirmDialog } from './ConfirmDialog';
import { DeleteAccountDialogs } from './DeleteAccount';
import { LanguageButton } from './LanguageButton';
import { inDialog } from './dialogLayer';

interface AccountChipProps {
  user: LabUser;
  /** Missing = no accounts (local / open mode): a guest menu without sign-out. */
  onSignOut?: () => void;
  /** "הפרופיל שלי": the child's nickname and picture replace Google's in the header. */
  profile?: KidProfile;
  onProfile?: () => void;
  /** 🏅 "התעודה שלי" (a printable lab certificate). */
  onCertificate?: () => void;
  /** Phones: sound and the admin page live in this menu, so the header stays one row on narrow screens. */
  sounds: boolean;
  onToggleSounds: () => void;
  onAdmin?: () => void;
  /** Show "🗑️ מחיקת החשבון" (not for the owner – that account can't be deleted). */
  canDelete?: boolean;
}

/**
 * The signed-in user in the header: the picture (and the name on wide screens) opens the account menu on every
 * screen – privacy policy, account deletion and sign-out live here (grown-up things, out of the kids' way).
 * Phones also get sound, the language and the admin page in the menu (bigger screens have their own header buttons for those).
 */
export function AccountChip({ user, onSignOut, profile = {}, onProfile, onCertificate, sounds, onToggleSounds, onAdmin, canDelete = true }: AccountChipProps) {
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const t = useT();
  // Sign-out, the privacy page and account deletion are for grown-ups (Google Play Families).
  const { ask, gate } = useParentGate();

  // Close the menu on Escape or a tap outside it.
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    const onDown = (e: PointerEvent) => !boxRef.current?.contains(e.target as Node) && !inDialog(e.target) && setMenu(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [menu]);

  // 👑 the crown when this child's hero was last week's hero of the hall
  const crowned = useSyncExternalStore(subscribeConfig, wearsCrown);
  const picture = <ProfileAvatar profile={profile} photoUrl={user.avatarUrl} crown={crowned} crownClass="text-2xl" />;
  /** The child's nickname when they chose one, else the account's name. */
  const shownName = profile.name ?? user.name;

  const item = 'flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-start text-lg font-bold hover:bg-lab-mist';
  /** Grown-up links: smaller and quieter than the kid items. */
  const small = 'flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-start text-base font-semibold text-lab-ink/70 hover:bg-lab-mist';

  return (
    <>
      <div ref={boxRef} className="relative">
        <button
          type="button"
          onClick={() => setMenu((m) => !m)}
          aria-expanded={menu}
          aria-haspopup="menu"
          aria-label={t('account.menu', { name: shownName })}
          className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-2xl border-[3px] border-lab-neon/50 bg-white/10 px-0.5 text-white hover:bg-white/20 sm:h-[52px] sm:min-w-[52px] xl:px-2"
        >
          {picture}
          <span className="hidden max-w-[9rem] truncate text-sm font-bold xl:inline">{shownName}</span>
        </button>
        <AnimatePresence>
          {menu && (
            <motion.div
              role="menu"
              initial={{ opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="absolute top-full end-0 z-50 mt-2 flex w-60 flex-col gap-1 rounded-3xl border-[3px] border-lab-ink bg-white p-2 text-lab-ink shadow-soft"
            >
              <p className="truncate px-3 pt-1 text-sm font-bold text-lab-ink/60">{shownName}</p>
              {onProfile && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    onProfile();
                  }}
                  className={item}
                >
                  <span className="w-6 text-center text-2xl" aria-hidden>
                    🧑‍🔬
                  </span>
                  {t('account.profile')}
                </button>
              )}
              {onCertificate && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    onCertificate();
                  }}
                  className={item}
                >
                  <span className="w-6 text-center text-2xl" aria-hidden>
                    🏅
                  </span>
                  {t('account.certificate')}
                </button>
              )}
              {/* Phones only – bigger screens have header buttons for sound and the admin page. */}
              <button type="button" role="menuitemcheckbox" aria-checked={sounds} onClick={onToggleSounds} className={`${item} sm:hidden`}>
                {sounds ? <Volume2 className="size-6" aria-hidden /> : <VolumeX className="size-6 text-lab-ink/50" aria-hidden />}
                {sounds ? t('sound.on') : t('sound.off')}
              </button>
              {onAdmin && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    onAdmin();
                  }}
                  className={`${item} sm:hidden`}
                >
                  <ShieldCheck className="size-6" aria-hidden />
                  {t('nav.admin')}
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    ask(() => setAsking(true));
                  }}
                  className={item}
                >
                  <LogOut className="size-6" aria-hidden />
                  {t('account.signOut')}
                </button>
              )}

              <hr className="mx-2 my-1 border-t-2 border-dashed border-lab-ink/15" />
              <LanguageButton look="menu" className={small} onSwitch={() => setMenu(false)} />
              <a
                href={t('account.privacyHref')}
                role="menuitem"
                className={small}
                onClick={(e) => {
                  e.preventDefault();
                  setMenu(false);
                  ask(() => window.location.assign(t('account.privacyHref')));
                }}
              >
                <span className="w-6 text-center" aria-hidden>
                  🔒
                </span>
                {t('account.privacy')}
              </a>
              {canDelete && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    ask(() => setDeleting(true));
                  }}
                  className={small}
                >
                  <span className="w-6 text-center" aria-hidden>
                    🗑️
                  </span>
                  {t('account.delete')}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {asking && (
          <ConfirmDialog
            emoji="👋"
            title={t('account.signOutTitle', { name: user.name })}
            text={t('account.signOutText')}
            options={[
              // The dialog adds its own "✋ ביטול" button.
              { label: t('account.signOutConfirm'), variant: 'orange', onClick: () => onSignOut?.() },
            ]}
            onCancel={() => setAsking(false)}
          />
        )}
      </AnimatePresence>
      {gate}
      {deleting && <DeleteAccountDialogs onClose={() => setDeleting(false)} />}
    </>
  );
}

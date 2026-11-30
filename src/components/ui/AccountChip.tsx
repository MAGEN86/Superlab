import { AnimatePresence, motion } from 'framer-motion';
import { LogOut, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { LabUser } from '../../services/auth';
import { ConfirmDialog } from './ConfirmDialog';

interface AccountChipProps {
  user: LabUser;
  onSignOut: () => void;
  /** Phones: sound and the admin page live in this menu, so the header stays one row on narrow screens. */
  sounds: boolean;
  onToggleSounds: () => void;
  onAdmin?: () => void;
}

/**
 * The signed-in user in the header.
 * Phones: just the picture → a small menu (sound, admin page, sign out).
 * Bigger screens: picture, name (wide screens) and a sign-out button (sound / admin have their own buttons there).
 */
export function AccountChip({ user, onSignOut, sounds, onToggleSounds, onAdmin }: AccountChipProps) {
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  // Close the menu on Escape or a tap outside it.
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    const onDown = (e: PointerEvent) => !boxRef.current?.contains(e.target as Node) && setMenu(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [menu]);

  const picture = user.avatarUrl ? (
    <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-9 rounded-full border-2 border-white/70" />
  ) : (
    <span className="text-2xl" aria-hidden>
      🧑‍🔬
    </span>
  );

  const item = 'flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-start text-lg font-bold hover:bg-lab-mist';

  return (
    <>
      {/* Phones: picture → menu */}
      <div ref={boxRef} className="relative sm:hidden">
        <button
          type="button"
          onClick={() => setMenu((m) => !m)}
          aria-expanded={menu}
          aria-haspopup="menu"
          aria-label={`${user.name} – תפריט`}
          className="flex size-11 items-center justify-center rounded-2xl border-[3px] border-lab-neon/50 bg-white/10"
        >
          {picture}
        </button>
        <AnimatePresence>
          {menu && (
            <motion.div
              role="menu"
              initial={{ opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="absolute top-full end-0 z-50 mt-2 flex w-56 flex-col gap-1 rounded-3xl border-[3px] border-lab-ink bg-white p-2 text-lab-ink shadow-soft"
            >
              <p className="truncate px-3 pt-1 text-sm font-bold text-lab-ink/60">{user.name}</p>
              <button type="button" role="menuitemcheckbox" aria-checked={sounds} onClick={onToggleSounds} className={item}>
                {sounds ? <Volume2 className="size-6" aria-hidden /> : <VolumeX className="size-6 text-lab-ink/50" aria-hidden />}
                {sounds ? 'צלילים: פועלים' : 'צלילים: כבויים'}
              </button>
              {onAdmin && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    onAdmin();
                  }}
                  className={item}
                >
                  <ShieldCheck className="size-6" aria-hidden />
                  דף ניהול
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  setAsking(true);
                }}
                className={item}
              >
                <LogOut className="size-6" aria-hidden />
                התנתקות
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Tablets and up */}
      <span className="hidden items-center gap-1 rounded-2xl border-[3px] border-lab-neon/50 bg-white/10 p-1 ps-2 sm:flex">
        {picture}
        <span className="hidden max-w-[9rem] truncate text-sm font-bold xl:inline">{user.name}</span>
        <button
          type="button"
          onClick={onSignOut}
          aria-label="התנתקות"
          title="התנתקות"
          className="flex size-10 items-center justify-center rounded-xl text-white hover:bg-white/20"
        >
          <LogOut className="size-5" aria-hidden />
        </button>
      </span>

      <AnimatePresence>
        {asking && (
          <ConfirmDialog
            emoji="👋"
            title={`להתנתק, ${user.name}?`}
            text="הגיבורים והספרים שמורים בחשבון ומחכים לכניסה הבאה."
            options={[
              { label: '👋 כן, להתנתק', variant: 'orange', onClick: onSignOut },
              { label: 'ביטול', variant: 'white', onClick: () => setAsking(false) },
            ]}
            onCancel={() => setAsking(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

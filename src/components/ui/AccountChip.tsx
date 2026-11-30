import { AnimatePresence } from 'framer-motion';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import type { LabUser } from '../../services/auth';
import { ConfirmDialog } from './ConfirmDialog';

/**
 * The signed-in user in the header. Phones: just the picture (tap → "sign out?"), to keep the header in one row.
 * Bigger screens: picture, name (wide screens) and a sign-out button.
 */
export function AccountChip({ user, onSignOut }: { user: LabUser; onSignOut: () => void }) {
  const [asking, setAsking] = useState(false);
  const picture = user.avatarUrl ? (
    <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-9 rounded-full border-2 border-white/70" />
  ) : (
    <span className="text-2xl" aria-hidden>
      🧑‍🔬
    </span>
  );

  return (
    <>
      {/* Phones */}
      <button
        type="button"
        onClick={() => setAsking(true)}
        aria-label={`${user.name} – התנתקות`}
        className="flex size-11 items-center justify-center rounded-2xl border-[3px] border-lab-neon/50 bg-white/10 sm:hidden"
      >
        {picture}
      </button>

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

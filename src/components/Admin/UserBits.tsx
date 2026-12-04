import { AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { adminApi, type AdminUser } from '../../services/appConfig';
import { Button3D } from '../ui/Button3D';
import { ConfirmDialog } from '../ui/ConfirmDialog';

export function UserAvatar({ user, size = 'md' }: { user: AdminUser; size?: 'md' | 'lg' }) {
  const cls = size === 'lg' ? 'size-16' : 'size-11';
  return user.avatar_url ? (
    <img src={user.avatar_url} alt="" referrerPolicy="no-referrer" className={`${cls} shrink-0 rounded-full border-[3px] border-lab-ink`} />
  ) : (
    <span className={`${cls} flex shrink-0 items-center justify-center rounded-full border-[3px] border-lab-ink bg-lab-mist text-2xl`} aria-hidden>
      🧑‍🔬
    </span>
  );
}

export function StatusBadge({ user }: { user: AdminUser }) {
  return user.approved ? (
    <span className="shrink-0 rounded-full bg-lab-green/20 px-3 py-1 text-sm font-bold whitespace-nowrap text-green-800">✅ מאושר</span>
  ) : (
    <span className="shrink-0 rounded-full bg-lab-orange/25 px-3 py-1 text-sm font-bold whitespace-nowrap text-orange-800">⏳ ממתין / חסום</span>
  );
}

/** Approve a waiting user, or block an approved one (asks first). */
export function AccessButton({ user, onChanged }: { user: AdminUser; onChanged: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const change = async (approved: boolean) => {
    setAsking(false);
    setBusy(true);
    setFailed(false);
    try {
      await adminApi.setAccess(user.id, approved);
      onChanged();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const who = user.name || user.email || 'המשתמש';
  return (
    <>
      {user.approved ? (
        <Button3D variant="white" disabled={busy} onClick={() => setAsking(true)}>
          ⛔ לחסום
        </Button3D>
      ) : (
        <Button3D variant="green" disabled={busy} onClick={() => void change(true)}>
          ✅ לאשר
        </Button3D>
      )}
      {failed && (
        <span role="alert" className="text-sm font-bold text-red-700">
          😕 לא נשמר
        </span>
      )}
      <AnimatePresence>
        {asking && (
          <ConfirmDialog
            emoji="⛔"
            title={`לחסום את ${who}?`}
            text="לא תהיה לו/ה יותר גישה למעבדה וליצירות. היצירות לא נמחקות, ואפשר לאשר שוב בכל רגע."
            options={[
              // The dialog adds its own "✋ ביטול" button.
              { label: '⛔ כן, לחסום', variant: 'orange', onClick: () => void change(false) },
            ]}
            onCancel={() => setAsking(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

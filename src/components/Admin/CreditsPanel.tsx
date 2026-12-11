import { Minus, Plus } from 'lucide-react';
import { useCallback, useState, type FormEvent } from 'react';
import { adminApi, type AdminUser } from '../../services/appConfig';
import { Button3D } from '../ui/Button3D';
import { ConfirmBubble } from '../ui/ConfirmBubble';

const QUICK = [5, 10, 20] as const;

type Pending = { mode: 'add' | 'set'; value: number };

/** The bubble's question for a change waiting for "yes". */
function question({ mode, value }: Pending, who: string): string {
  if (mode === 'set') return `🎯 לקבוע ל${who} בדיוק ${value} קרדיטים?`;
  return value > 0 ? `🪙 להוסיף ${value} קרדיטים ל${who}?` : `➖ להוריד ${-value} קרדיטים מ${who}?`;
}

/** Add, remove or set a user's credits (the owner's own too). Every change asks "are you sure?" in a bubble first. */
export function CreditsPanel({ user, isMe, onChanged }: { user: AdminUser; isMe: boolean; onChanged: () => void }) {
  const [balance, setBalance] = useState(user.credits);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const cancel = useCallback(() => setPending(null), []);
  const who = isMe ? 'עצמך' : `־${user.name || user.email || 'המשתמש'}`;

  const change = async (mode: 'add' | 'set', value: number) => {
    if (!Number.isFinite(value) || (mode === 'set' && value < 0) || (mode === 'add' && value === 0)) return;
    setBusy(true);
    setMessage(null);
    try {
      const next = await adminApi.changeCredits(user.id, mode, Math.round(value), isMe);
      setBalance(next);
      setAmount('');
      setMessage(`✅ היתרה עכשיו ${next}`);
      onChanged();
    } catch {
      setMessage('😕 לא נשמר. נסו שוב.');
    } finally {
      setBusy(false);
    }
  };

  /** Ask first (the bubble); the change runs only on "yes". */
  const ask = (mode: 'add' | 'set', value: number) => {
    if (!Number.isFinite(value) || (mode === 'set' && value < 0) || (mode === 'add' && value === 0)) return;
    setMessage(null);
    setPending({ mode, value: Math.round(value) });
  };

  const typed = Number(amount);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (typed > 0) ask('add', typed);
  };

  return (
    <section className="card-comic flex flex-col gap-3 p-5" aria-label="קרדיטים">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-xl font-black">🪙 קרדיטים {isMe && <span className="text-base text-lab-purple">(שלך)</span>}</h3>
        <span className="font-display text-3xl font-black" aria-live="polite">
          {balance}
        </span>
      </div>

      <ConfirmBubble
        open={pending !== null}
        question={pending ? question(pending, who) : ''}
        confirmLabel="✅ כן"
        cancelLabel="ביטול"
        confirmVariant="green"
        onConfirm={() => {
          if (!pending) return;
          setPending(null);
          void change(pending.mode, pending.value);
        }}
        onCancel={cancel}
        className="flex flex-col gap-3"
      >
        <div className="flex flex-wrap gap-2" role="group" aria-label="הוספה מהירה">
          {QUICK.map((n) => (
            <Button3D key={n} variant="yellow" disabled={busy} onClick={() => ask('add', n)}>
              +{n}
            </Button3D>
          ))}
        </div>

        <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[8rem] flex-1 flex-col gap-1 font-bold">
            כמות
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={100000}
              className="input-kid"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="למשל 20"
            />
          </label>
          <Button3D type="submit" variant="green" disabled={busy || !(typed > 0)} aria-label="להוסיף את הכמות">
            <Plus className="size-6" aria-hidden />
            להוסיף
          </Button3D>
          <Button3D variant="white" disabled={busy || !(typed > 0)} onClick={() => ask('add', -typed)} aria-label="להוריד את הכמות">
            <Minus className="size-6" aria-hidden />
            להוריד
          </Button3D>
          <Button3D variant="white" disabled={busy || amount === '' || !(typed >= 0)} onClick={() => ask('set', typed)}>
            🎯 לקבוע בדיוק
          </Button3D>
        </form>
      </ConfirmBubble>

      {message && (
        <p role="status" className="font-bold">
          {message}
        </p>
      )}
    </section>
  );
}

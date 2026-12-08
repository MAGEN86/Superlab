import { LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi, type AdminUser, type PurchaseRow } from '../../services/appConfig';
import { formatDateTime, purchaseTotals } from './adminFormat';

const shekels = (n: number) => `₪${n.toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** 🛒 Credit purchases from the Play app: this month + all time, and the latest 300. */
export function PurchasesPanel({ users, onOpenUser }: { users: AdminUser[]; onOpenUser: (u: AdminUser) => void }) {
  const [rows, setRows] = useState<PurchaseRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    adminApi
      .purchases()
      .then((res) => live && setRows(res.rows))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  if (failed) return <p role="alert" className="rounded-2xl bg-red-100 p-4 font-bold text-red-700">😕 לא הצלחנו לטעון את הקניות. נסו "רענון".</p>;
  if (!rows) return <LoaderCircle className="mx-auto size-10 animate-spin text-lab-purple" aria-label="טוען" />;

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const month = purchaseTotals(rows, monthStart);
  const all = purchaseTotals(rows);
  const userOf = (id: string | null) => users.find((u) => u.id === id);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          { title: '📅 החודש', t: month },
          { title: '🗓️ מההתחלה', t: all },
        ].map(({ title, t }) => (
          <section key={title} className="card-comic flex flex-col gap-1 p-4">
            <h2 className="font-display text-xl font-black">{title}</h2>
            <p className="text-3xl font-black">{t.count} קניות</p>
            <p className="font-bold">🪙 {t.credits} קרדיטים נמכרו</p>
            <p className="font-bold">
              💳 בערך {shekels(t.gross)} <span className="text-sm font-normal text-lab-ink/60">שילמו ההורים</span>
            </p>
            <p className="font-bold">
              💰 בערך {shekels(t.net)} <span className="text-sm font-normal text-lab-ink/60">נשאר לך (אחרי מע״מ ו-15% ל-Google)</span>
            </p>
            {t.tests > 0 && <p className="text-sm text-lab-ink/60">🧪 ועוד {t.tests} קניות בדיקה (בלי כסף)</p>}
          </section>
        ))}
      </div>
      <p className="text-sm text-lab-ink/60">הסכומים מחושבים לפי מחירי החבילות שנקבעו – הסכום המדויק נמצא בדוחות של Play Console.</p>

      <section className="card-comic flex flex-col gap-2 p-4">
        <h2 className="font-display text-xl font-black">🧾 קניות אחרונות</h2>
        {rows.length === 0 && <p className="font-bold text-lab-ink/70">עוד אין קניות.</p>}
        <ul className="flex flex-col divide-y-2 divide-dashed divide-lab-ink/10">
          {rows.map((r) => {
            const u = userOf(r.user_id);
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="font-black">🪙 {r.credits}</span>
                {u ? (
                  <button type="button" onClick={() => onOpenUser(u)} className="font-bold underline-offset-4 hover:underline">
                    {u.name || u.email}
                  </button>
                ) : (
                  <span className="text-lab-ink/60">{r.user_id ? 'משתמש לא ידוע' : 'חשבון שנמחק'}</span>
                )}
                {r.test && <span className="rounded-full bg-lab-sky px-2 text-xs font-black">🧪 בדיקה</span>}
                <span className="ms-auto text-sm text-lab-ink/60" dir="ltr">
                  {r.order_id ?? r.product_id}
                </span>
                <span className="text-sm text-lab-ink/60">{formatDateTime(r.created_at)}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

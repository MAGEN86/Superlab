import { Plus, Trash2, Undo2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { builtInItems, builtInPersonality } from '../../data/catalog';
import type { AppConfig, CatalogItem, CatalogKind } from '../../types/appConfig';
import { Button3D } from '../ui/Button3D';
import { customId } from './adminFormat';

type ListKind = CatalogKind | 'personality';

const KINDS: readonly { id: ListKind; emoji: string; label: string; enHint: string }[] = [
  { id: 'animals', emoji: '🐾', label: 'חיות', enHint: 'e.g. red panda' },
  { id: 'powers', emoji: '⚡', label: 'כוחות-על', enHint: 'e.g. glowing rainbow beams' },
  { id: 'wear', emoji: '🦸', label: 'לבוש', enHint: 'e.g. a sparkly star cape' },
  { id: 'gear', emoji: '🗡️', label: 'נשקים וגאדג׳טים', enHint: 'e.g. a glowing toy laser sword' },
  { id: 'personality', emoji: '😄', label: 'אופי', enHint: '' },
];

interface ContentEditorProps {
  draft: AppConfig;
  onChange: (next: AppConfig) => void;
}

/** Add new choices for the creator, or hide built-in ones. Saved with the "save" bar of the admin page. */
export function ContentEditor({ draft, onChange }: ContentEditorProps) {
  const [kind, setKind] = useState<ListKind>('animals');
  const meta = KINDS.find((k) => k.id === kind)!;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="איזו רשימה">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="tab"
            aria-selected={kind === k.id}
            onClick={() => setKind(k.id)}
            className={`min-h-12 rounded-2xl border-[3px] border-lab-ink px-4 text-lg font-bold ${kind === k.id ? 'bg-lab-yellow' : 'bg-white'}`}
          >
            <span aria-hidden>{k.emoji}</span> {k.label}
          </button>
        ))}
      </div>

      {kind === 'personality' ? (
        <PersonalityList draft={draft} onChange={onChange} />
      ) : (
        <ItemList kind={kind} enHint={meta.enHint} draft={draft} onChange={onChange} />
      )}
    </div>
  );
}

function ItemList({ kind, enHint, draft, onChange }: { kind: CatalogKind; enHint: string; draft: AppConfig; onChange: (next: AppConfig) => void }) {
  const list = draft.catalog[kind];
  const hidden = new Set(list.hidden);
  const builtIn = builtInItems(kind);

  const update = (next: Partial<typeof list>) => onChange({ ...draft, catalog: { ...draft.catalog, [kind]: { ...list, ...next } } });
  const toggle = (id: string) => update({ hidden: hidden.has(id) ? list.hidden.filter((h) => h !== id) : [...list.hidden, id] });
  const remove = (id: string) => update({ added: list.added.filter((i) => i.id !== id), hidden: list.hidden.filter((h) => h !== id) });
  const add = (item: CatalogItem) => update({ added: [...list.added, item] });

  const items: RemovableItem[] = [
    ...list.added.map((i) => ({ key: i.id, emoji: i.emoji, title: i.labelHe, subtitle: i.labelEn, custom: true })),
    ...builtIn.map((i) => ({ key: i.id, emoji: i.emoji, title: i.labelHe, subtitle: i.labelEn, custom: false })),
  ];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <RemovableList items={items} hidden={hidden} onToggle={toggle} onDeleteForever={remove} />
      <AddItemForm enHint={enHint} onAdd={add} />
    </div>
  );
}

function AddItemForm({ enHint, onAdd }: { enHint: string; onAdd: (item: CatalogItem) => void }) {
  const [labelHe, setLabelHe] = useState('');
  const [labelEn, setLabelEn] = useState('');
  const [emoji, setEmoji] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!labelHe.trim() || !labelEn.trim() || !emoji.trim()) return;
    onAdd({ id: customId(labelEn), labelHe: labelHe.trim(), labelEn: labelEn.trim(), emoji: emoji.trim() });
    setLabelHe('');
    setLabelEn('');
    setEmoji('');
  };

  return (
    <form onSubmit={submit} className="card-comic flex flex-col gap-3 self-start p-4">
      <h3 className="font-display text-xl font-black">➕ להוסיף חדש</h3>
      <label className="flex flex-col gap-1 font-bold">
        שם בעברית (מה שהילדים רואים)
        <input className="input-kid" value={labelHe} onChange={(e) => setLabelHe(e.target.value)} maxLength={40} required />
      </label>
      <label className="flex flex-col gap-1 font-bold">
        באנגלית (בשביל ה-AI)
        <input className="input-kid" dir="ltr" value={labelEn} onChange={(e) => setLabelEn(e.target.value)} maxLength={120} placeholder={enHint} required />
      </label>
      <label className="flex flex-col gap-1 font-bold">
        אימוג׳י
        <input className="input-kid text-center text-2xl" value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={16} placeholder="🦄" required />
      </label>
      <Button3D type="submit" variant="purple">
        <Plus className="size-6" aria-hidden />
        להוסיף לרשימה
      </Button3D>
      <p className="text-sm text-lab-ink/60">השינויים נכנסים לתוקף אחרי לחיצה על "💾 שמירה".</p>
    </form>
  );
}

function PersonalityList({ draft, onChange }: { draft: AppConfig; onChange: (next: AppConfig) => void }) {
  const list = draft.catalog.personality;
  const hidden = new Set(list.hidden);
  const [text, setText] = useState('');
  const [emoji, setEmoji] = useState('');

  const update = (next: Partial<typeof list>) => onChange({ ...draft, catalog: { ...draft.catalog, personality: { ...list, ...next } } });
  const toggle = (p: string) => update({ hidden: hidden.has(p) ? list.hidden.filter((h) => h !== p) : [...list.hidden, p] });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const phrase = `${text.trim()} ${emoji.trim()}`.trim();
    if (!text.trim() || list.added.includes(phrase)) return;
    update({ added: [...list.added, phrase] });
    setText('');
    setEmoji('');
  };

  const items: RemovableItem[] = [
    ...list.added.map((p) => ({ key: p, title: p, custom: true })),
    ...builtInPersonality().map((p) => ({ key: p, title: p, custom: false })),
  ];
  const deleteForever = (p: string) => update({ added: list.added.filter((a) => a !== p), hidden: list.hidden.filter((h) => h !== p) });

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <RemovableList items={items} hidden={hidden} onToggle={toggle} onDeleteForever={deleteForever} />
      <form onSubmit={submit} className="card-comic flex flex-col gap-3 self-start p-4">
        <h3 className="font-display text-xl font-black">➕ רעיון חדש לאופי</h3>
        <label className="flex flex-col gap-1 font-bold">
          תיאור קצר
          <input className="input-kid" value={text} onChange={(e) => setText(e.target.value)} maxLength={50} placeholder="אוהב לטייל" required />
        </label>
        <label className="flex flex-col gap-1 font-bold">
          אימוג׳י
          <input className="input-kid text-center text-2xl" value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={8} placeholder="🎒" />
        </label>
        <Button3D type="submit" variant="purple">
          <Plus className="size-6" aria-hidden />
          להוסיף
        </Button3D>
      </form>
    </div>
  );
}

interface RemovableItem {
  key: string;
  emoji?: string;
  title: string;
  subtitle?: string;
  /** Added by the owner (can also be deleted for good); built-in items can only be removed / restored. */
  custom: boolean;
}

/**
 * What the kids can choose + a "removed" section. Removing hides the item from the creator (old heroes that
 * used it keep working); "↩️ להחזיר" brings it back; owner-added items can also be deleted for good.
 */
function RemovableList({
  items,
  hidden,
  onToggle,
  onDeleteForever,
}: {
  items: RemovableItem[];
  hidden: Set<string>;
  onToggle: (key: string) => void;
  onDeleteForever: (key: string) => void;
}) {
  const shown = items.filter((i) => !hidden.has(i.key));
  const removed = items.filter((i) => hidden.has(i.key));

  const label = (i: RemovableItem) => (
    <>
      {i.emoji && (
        <span className="text-3xl" aria-hidden>
          {i.emoji}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{i.title}</span>
        {i.subtitle && (
          <span className="block truncate text-sm text-lab-ink/60" dir="ltr">
            {i.subtitle}
          </span>
        )}
      </span>
      {i.custom && <span className="rounded-full bg-lab-purple/15 px-2 py-0.5 text-xs font-bold text-lab-purple">✨ שלי</span>}
    </>
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-sm font-bold text-lab-ink/70">✅ מופיעים לילדים: {shown.length}</p>
      <ul className="card-comic max-h-[32rem] divide-y-2 divide-lab-ink/10 overflow-auto p-0" aria-label="מופיעים לילדים">
        {shown.map((i) => (
          <li key={i.key} className="flex items-center gap-3 px-3 py-2">
            {label(i)}
            <button
              type="button"
              onClick={() => onToggle(i.key)}
              aria-label={`להסיר את ${i.title}`}
              className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border-2 border-red-200 bg-white px-3 text-sm font-bold text-red-700 hover:bg-red-50"
            >
              <Trash2 className="size-5" aria-hidden />
              להסיר
            </button>
          </li>
        ))}
      </ul>

      {removed.length > 0 && (
        <details className="card-comic p-0" open>
          <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-bold text-lab-ink/80">🗑️ הוסרו ({removed.length})</summary>
          <ul className="divide-y-2 divide-lab-ink/10 border-t-2 border-lab-ink/10" aria-label="הוסרו">
            {removed.map((i) => (
              <li key={i.key} className="flex items-center gap-3 bg-lab-ink/5 px-3 py-2 text-lab-ink/60">
                {label(i)}
                <button
                  type="button"
                  onClick={() => onToggle(i.key)}
                  aria-label={`להחזיר את ${i.title}`}
                  className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border-2 border-lab-green/40 bg-white px-3 text-sm font-bold text-green-800 hover:bg-green-50"
                >
                  <Undo2 className="size-5" aria-hidden />
                  להחזיר
                </button>
                {i.custom && (
                  <button
                    type="button"
                    onClick={() => onDeleteForever(i.key)}
                    aria-label={`למחוק לגמרי את ${i.title}`}
                    title="מחיקה לגמרי"
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl border-2 border-red-200 bg-white text-red-600 hover:bg-red-50"
                  >
                    <X className="size-5" aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

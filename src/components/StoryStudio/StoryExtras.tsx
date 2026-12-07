import { motion } from 'framer-motion';
import { Check, Pencil, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { playSound } from '../../services/sound';
import { Button3D } from '../ui/Button3D';
import { useT } from '../../hooks/useLang';

/** The optional extras of the story form (friend, villain, the child's own idea): a button first, then a fold-out pick. */

export interface PickItem {
  id: string;
  label: string;
  emoji?: string;
  imageUrl?: string;
}

/** One tile: picture (or emoji) on top, the FULL name under it (wraps, never cut). Tiles in a row share one height. */
export function PickTile({ item, selected, onClick, hint }: { item: PickItem; selected: boolean; onClick: () => void; hint?: string }) {
  return (
    <motion.button
      type="button"
      aria-pressed={selected}
      aria-label={hint ? `${item.label} – ${hint}` : undefined}
      onClick={() => {
        playSound(selected ? 'unpop' : 'pop');
        onClick();
      }}
      whileTap={{ scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className={`relative flex h-full w-full flex-col items-center gap-1.5 rounded-2xl border-[3px] p-2 text-center text-sm leading-tight font-bold break-words sm:text-base ${
        selected ? 'border-lab-ink bg-lab-purple text-white ring-4 ring-lab-yellow' : 'tile-soft border-lab-purple/25 hover:border-lab-ink/50'
      }`}
    >
      {item.imageUrl ? (
        <img src={item.imageUrl} alt="" draggable={false} className="aspect-square w-full rounded-xl object-cover" />
      ) : (
        <span className="text-4xl leading-none" aria-hidden>
          {item.emoji}
        </span>
      )}
      <span className="flex w-full flex-1 items-center justify-center">{item.label}</span>
      {selected && (
        <span className="absolute -top-2 -end-2 flex size-6 items-center justify-center rounded-full border-2 border-white bg-lab-yellow text-lab-ink shadow" aria-hidden>
          <Check className="size-4" strokeWidth={3} />
        </span>
      )}
    </motion.button>
  );
}

interface FoldPickProps {
  /** Button text before anything is chosen, e.g. "🤝 להביא חבר לסיפור". */
  addLabel: string;
  /** Question shown once the pick is open / made. */
  title: string;
  items: readonly PickItem[];
  selectedId: string | null;
  /** The chosen item when it is not one of `items` (e.g. a villain the child typed). */
  chosen?: PickItem | null;
  onSelect: (id: string | null) => void;
  /** Grid columns, e.g. "grid-cols-3 sm:grid-cols-4". */
  columns: string;
  /** Extra tile at the end of the open grid (e.g. "✏️ נבל אחר"). */
  extraTile?: ReactNode;
  /** Shown under the open grid (e.g. the free-text input of the extra tile). */
  below?: ReactNode;
  /** Open state is controlled from outside when given (so the extra tile can close it). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * Button → grid of choices → only the chosen one stays on screen. Tapping the chosen one opens the grid again;
 * in the grid, tapping the chosen one again removes it.
 */
export function FoldPick({ addLabel, title, items, selectedId, chosen: chosenProp, onSelect, columns, extraTile, below, open: openProp, onOpenChange }: FoldPickProps) {
  const t = useT();
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (next: boolean) => (onOpenChange ? onOpenChange(next) : setOpenState(next));
  const chosen = chosenProp ?? items.find((i) => i.id === selectedId) ?? null;

  if (!open && !chosen) {
    return (
      <Button3D variant="white" onClick={() => setOpen(true)} className="mx-auto w-full max-w-md">
        {addLabel}
        <span className="text-sm font-bold text-lab-ink/60">{t('extras.optional')}</span>
      </Button3D>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-display text-center text-2xl font-black">{title}</h3>
      {open ? (
        <>
          <div className={`shine-wave grid gap-2 sm:gap-3 ${columns}`}>
            {items.map((item) => (
              <PickTile
                key={item.id}
                item={item}
                selected={item.id === selectedId}
                onClick={() => {
                  onSelect(item.id === selectedId ? null : item.id);
                  setOpen(false);
                }}
              />
            ))}
            {extraTile}
          </div>
          {below}
          <p className="text-center text-sm text-lab-ink/60">{chosen ? t('extras.tapAgainRemoves') : t('extras.pickOne')}</p>
        </>
      ) : (
        chosen && (
          <>
            <div className="mx-auto w-36 sm:w-40">
              <PickTile item={chosen} selected onClick={() => setOpen(true)} hint={t('extras.tapToChange')} />
            </div>
            <p className="text-center text-sm text-lab-ink/60">{t('extras.wantChange')}</p>
          </>
        )
      )}
    </section>
  );
}

/** The child's own idea for the story: a button → a text box with a small ✓ → a saved note that can be edited or removed. */
export function IdeaNote({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  const save = () => {
    onChange(draft.trim());
    setEditing(false);
  };

  if (!editing && !value) {
    return (
      <Button3D
        variant="white"
        onClick={() => {
          setDraft('');
          setEditing(true);
        }}
        className="mx-auto w-full max-w-md"
      >
        {t('extras.ideaButton')}
        <span className="text-sm font-bold text-lab-ink/60">{t('extras.optional')}</span>
      </Button3D>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-display text-center text-2xl font-black">{t('extras.ideaTitle')}</h3>
      {editing ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <textarea
            className="input-kid min-h-28 py-3 leading-relaxed"
            placeholder={t('extras.ideaHint')}
            value={draft}
            maxLength={300}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={t('extras.ideaLabel')}
            autoFocus
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-lab-ink/60">
              {t('extras.ideaCount', { count: draft.length })}
            </span>
            <button
              type="submit"
              aria-label={t('extras.saveIdea')}
              className="btn-3d flex size-12 shrink-0 items-center justify-center bg-lab-green p-0 text-white"
            >
              <Check className="size-7" strokeWidth={3} aria-hidden />
            </button>
          </div>
        </form>
      ) : (
        <div className="overflow-hidden rounded-2xl border-[3px] border-lab-ink bg-lab-cream">
          <p className="px-4 py-3 text-base leading-relaxed font-bold break-words whitespace-pre-line sm:text-lg">📝 {value}</p>
          {/* Footer: two equal, labelled buttons across the whole card – same on every screen. */}
          <div className="grid grid-cols-2 gap-2 border-t-2 border-dashed border-lab-ink/20 bg-white/60 p-2">
            <button
              type="button"
              onClick={() => {
                setDraft(value);
                setEditing(true);
              }}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-lab-ink/20 bg-white font-bold shadow-pop-sm hover:bg-lab-yellow"
            >
              <Pencil className="size-5" aria-hidden />
              {t('extras.change')}
            </button>
            <button
              type="button"
              onClick={() => onChange('')}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-lab-ink/20 bg-white font-bold shadow-pop-sm hover:bg-lab-pink hover:text-white"
            >
              <Trash2 className="size-5" aria-hidden />
              {t('extras.delete')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

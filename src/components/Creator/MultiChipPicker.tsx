import { Plus } from 'lucide-react';
import { useState } from 'react';
import type { LabeledOption } from '../../data/options';
import { Chip } from '../ui/Chip';
import { useLang, useT } from '../../hooks/useLang';
import { optionName } from '../../i18n/options';

interface MultiChipPickerProps {
  options: readonly LabeledOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  addPlaceholder: string;
  customEmoji: string;
  /** Labels owned by sibling pickers (not shown here as "custom"). */
  knownLabels?: readonly string[];
  /** Show the "משהו אחר" free-text chip (default true). */
  allowCustom?: boolean;
  /** At most this many of THIS picker's items (presets + own free text); the rest wait until one is removed. */
  max?: number;
}

/** Multi-select chips (values are Hebrew labels). Free text is tucked behind a "משהו אחר" chip. */
export function MultiChipPicker({ options, selected, onChange, addPlaceholder, customEmoji, knownLabels = [], allowCustom = true, max = Infinity }: MultiChipPickerProps) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const presetLabels = options.map((o) => o.labelHe);
  const customItems = allowCustom ? selected.filter((s) => !presetLabels.includes(s) && !knownLabels.includes(s)) : [];
  const full = selected.filter((s) => presetLabels.includes(s)).length + customItems.length >= max;

  const toggle = (label: string) => {
    if (selected.includes(label)) onChange(selected.filter((s) => s !== label));
    else if (!full) onChange([...selected, label]);
  };

  const add = () => {
    const text = draft.trim();
    if (text && !selected.includes(text) && !full) onChange([...selected, text]);
    setDraft('');
    setOpen(false);
  };

  return (
    <div className="flex flex-col gap-4">
      {max !== Infinity && (
        <p className="text-center text-lg text-lab-ink/70" aria-live="polite">
          {full ? t('creator.pickedMax', { max }) : t('creator.pickUpTo', { max })}
        </p>
      )}
      {/* A fixed grid: every chip keeps its cell, so picking never moves or wraps anything. */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
        {options.map((o) => (
          <Chip
            key={o.id}
            emoji={o.emoji}
            label={optionName(o, lang)}
            selected={selected.includes(o.labelHe)}
            disabled={full && !selected.includes(o.labelHe)}
            onToggle={() => toggle(o.labelHe)}
          />
        ))}
        {customItems.map((item) => (
          <Chip key={item} emoji={customEmoji} label={item} selected onToggle={() => toggle(item)} onRemove={() => toggle(item)} />
        ))}
        {allowCustom && !open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            disabled={full}
            className="flex min-h-12 disabled:opacity-40 w-full items-center gap-2 rounded-2xl border-[3px] border-dashed border-lab-ink/40 bg-white px-3 text-sm font-bold hover:bg-lab-cream sm:min-h-[52px] sm:text-base"
          >
            <Plus className="size-5" strokeWidth={3} aria-hidden />
            {t('creator.something')}
          </button>
        )}
      </div>
      {open && (
        <form
          className="mx-auto flex w-full max-w-lg gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            className="input-kid"
            placeholder={addPlaceholder}
            value={draft}
            maxLength={30}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={addPlaceholder}
            autoFocus
          />
          <button type="submit" disabled={!draft.trim()} className="btn-3d shrink-0 bg-lab-green text-white">
            {t('creator.add')}
          </button>
        </form>
      )}
    </div>
  );
}

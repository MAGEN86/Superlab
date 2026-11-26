import { Plus } from 'lucide-react';
import { useState } from 'react';
import type { LabeledOption } from '../../data/options';
import { Chip } from '../ui/Chip';

interface MultiChipPickerProps {
  options: readonly LabeledOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  addPlaceholder: string;
  customEmoji: string;
}

/** Multi-select chip grid (values are Hebrew labels) + free-text "add your own". */
export function MultiChipPicker({ options, selected, onChange, addPlaceholder, customEmoji }: MultiChipPickerProps) {
  const [draft, setDraft] = useState('');
  const presetLabels = options.map((o) => o.labelHe);
  const customItems = selected.filter((s) => !presetLabels.includes(s));

  const toggle = (label: string) =>
    onChange(selected.includes(label) ? selected.filter((s) => s !== label) : [...selected, label]);

  const add = () => {
    const text = draft.trim();
    if (!text || selected.includes(text)) return;
    onChange([...selected, text]);
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        {options.map((o) => (
          <Chip key={o.id} emoji={o.emoji} label={o.labelHe} selected={selected.includes(o.labelHe)} onToggle={() => toggle(o.labelHe)} />
        ))}
        {customItems.map((item) => (
          <Chip key={item} emoji={customEmoji} label={item} selected onToggle={() => toggle(item)} onRemove={() => toggle(item)} />
        ))}
      </div>
      <form
        className="flex gap-2"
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
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="btn-3d shrink-0 bg-lab-green px-4 text-white"
          aria-label="הוסף"
        >
          <Plus className="size-6" strokeWidth={3} aria-hidden />
          <span className="hidden sm:inline">הוסף</span>
        </button>
      </form>
    </div>
  );
}

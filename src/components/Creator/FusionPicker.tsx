import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { playSound } from '../../services/sound';
import type { AnimalChoice, FusionLayout } from '../../types/hero';

interface FusionPickerProps {
  first: AnimalChoice;
  second: AnimalChoice;
  value: FusionLayout;
  onChange: (next: FusionLayout) => void;
}

/** A tiny tag next to an animal: "ראש" / "גוף". */
function Tag({ children, on }: { children: ReactNode; on: boolean }) {
  return (
    <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-black leading-none sm:text-xs ${on ? 'bg-lab-purple text-white' : 'bg-lab-ink/10 text-lab-ink/70'}`}>
      {children}
    </span>
  );
}

/** A tiny "totem": the head animal on top, the body animal below – each with a short tag. */
function Totem({ head, body, on }: { head: AnimalChoice; body: AnimalChoice; on: boolean }) {
  return (
    <span className="flex flex-col items-center gap-1" aria-hidden>
      <span className="flex items-center gap-1">
        <span className="text-3xl leading-none sm:text-4xl">{head.emoji}</span>
        <Tag on={on}>ראש</Tag>
      </span>
      <span className="flex items-center gap-1">
        <span className="text-3xl leading-none sm:text-4xl">{body.emoji}</span>
        <Tag on={on}>גוף</Tag>
      </span>
    </span>
  );
}

/**
 * "Who is the head and who is the body?" – three picture cards. Each shows the animals stacked with a short
 * "ראש" / "גוף" tag (the full sentence is the accessible name). Cards keep their size when picked.
 */
export function FusionPicker({ first, second, value, onChange }: FusionPickerProps) {
  const card = (layout: FusionLayout, picture: (on: boolean) => ReactNode, label: string) => {
    const on = value === layout;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        aria-label={label}
        title={label}
        onClick={() => {
          playSound('pop');
          onChange(layout);
        }}
        className={`relative flex min-h-[112px] flex-col items-center justify-center rounded-2xl border-[3px] p-2 transition-colors sm:min-h-[128px] ${
          on ? 'border-lab-purple bg-lab-purple/10' : 'border-lab-ink/15 bg-white hover:border-lab-ink/40'
        }`}
      >
        {picture(on)}
        {on && (
          <span className="absolute -top-2 -end-2 flex size-6 items-center justify-center rounded-full border-2 border-white bg-lab-purple text-white shadow" aria-hidden>
            <Check className="size-4" strokeWidth={3} />
          </span>
        )}
      </button>
    );
  };

  return (
    <section className="flex flex-col gap-2 rounded-3xl bg-lab-mist/70 p-3" aria-labelledby="fusion-title">
      <h3 id="fusion-title" className="text-center text-base font-black sm:text-lg">
        🧩 מי יהיה הראש ומי הגוף?
      </h3>
      <div className="grid grid-cols-3 gap-2 sm:gap-3" role="radiogroup" aria-labelledby="fusion-title">
        {card('top-bottom', (on) => <Totem head={first} body={second} on={on} />, `ראש של ${first.nameHe}, גוף של ${second.nameHe}`)}
        {card('bottom-top', (on) => <Totem head={second} body={first} on={on} />, `ראש של ${second.nameHe}, גוף של ${first.nameHe}`)}
        {card(
          'free',
          (on) => (
            <span className="flex flex-col items-center gap-1.5" aria-hidden>
              <span className="text-4xl leading-none sm:text-5xl">🎲</span>
              <Tag on={on}>הפתעה</Tag>
            </span>
          ),
          'הפתעה – ה-AI יחליט איך לחבר',
        )}
      </div>
    </section>
  );
}

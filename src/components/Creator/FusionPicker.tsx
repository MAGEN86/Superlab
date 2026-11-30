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

/** A tiny "totem": the head animal on top, the body animal below. */
function Totem({ head, body }: { head: AnimalChoice; body: AnimalChoice }) {
  return (
    <span className="flex flex-col items-center leading-none" aria-hidden>
      <span className="text-3xl sm:text-4xl">{head.emoji}</span>
      <span className="my-0.5 h-0.5 w-8 rounded-full bg-lab-ink/15" />
      <span className="text-3xl sm:text-4xl">{body.emoji}</span>
    </span>
  );
}

/** "ראש של אריה" / "גוף של תמנון" – both parts named, so each card is clear. */
function HeadBody({ head, body }: { head: AnimalChoice; body: AnimalChoice }) {
  return (
    <>
      <span>⬆️ ראש של {head.nameHe}</span>
      <span>⬇️ גוף של {body.nameHe}</span>
    </>
  );
}

/**
 * "Who is the head and who is the body?" – three picture cards instead of text + toggle buttons.
 * Cards keep their size when picked (purple frame + corner ✓), so nothing jumps.
 */
export function FusionPicker({ first, second, value, onChange }: FusionPickerProps) {
  const card = (layout: FusionLayout, picture: ReactNode, caption: ReactNode, label: string) => {
    const on = value === layout;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        aria-label={label}
        onClick={() => {
          playSound('pop');
          onChange(layout);
        }}
        className={`relative flex min-h-[124px] flex-col items-center justify-center gap-1.5 rounded-2xl border-[3px] p-2 text-center transition-colors sm:min-h-[140px] ${
          on ? 'border-lab-purple bg-lab-purple/10' : 'border-lab-ink/15 bg-white hover:border-lab-ink/40'
        }`}
      >
        {picture}
        <span className={`flex flex-col text-xs font-bold leading-tight sm:text-sm ${on ? 'text-lab-purple' : 'text-lab-ink/80'}`}>{caption}</span>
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
        {card('top-bottom', <Totem head={first} body={second} />, <HeadBody head={first} body={second} />, `ראש של ${first.nameHe}, גוף של ${second.nameHe}`)}
        {card('bottom-top', <Totem head={second} body={first} />, <HeadBody head={second} body={first} />, `ראש של ${second.nameHe}, גוף של ${first.nameHe}`)}
        {card(
          'free',
          <span className="text-4xl leading-none sm:text-5xl" aria-hidden>
            🎲
          </span>,
          'ה-AI יחליט',
          'ה-AI יחליט איך לחבר',
        )}
      </div>
    </section>
  );
}

import type { ReactNode } from 'react';

interface SectionProps {
  emoji: string;
  title: string;
  hint?: string;
  children: ReactNode;
}

/** Titled comic card used for each Creator step. */
export function Section({ emoji, title, hint, children }: SectionProps) {
  return (
    <section className="card-comic flex flex-col gap-4 p-4 sm:p-5">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-display flex items-center gap-2 text-xl font-black sm:text-2xl">
          <span className="text-3xl" aria-hidden>
            {emoji}
          </span>
          {title}
        </h2>
        {hint && <p className="text-base text-lab-ink/60">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

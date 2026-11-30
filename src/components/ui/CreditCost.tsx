import { useAppConfig, useCredits } from '../../hooks/useAppConfig';

/** "🪙 5" next to a button that draws AI pictures. Nothing when credits are not used here or pictures are free. */
export function CreditCost({ pictures }: { pictures: number }) {
  const credits = useCredits();
  const perImage = useAppConfig().credits.perImage;
  const price = pictures * perImage;
  if (credits === null || price <= 0) return null;
  return (
    <span className="rounded-full bg-white/85 px-2 py-0.5 text-base font-black text-lab-ink" aria-label={`עולה ${price} קרדיטים`}>
      🪙 {price}
    </span>
  );
}

/** The balance chip in the header. */
export function CreditBalance() {
  const credits = useCredits();
  if (credits === null) return null;
  return (
    <span
      className={`flex min-h-11 items-center gap-1 rounded-2xl border-[3px] px-2 text-base font-black sm:min-h-[52px] sm:px-3 sm:text-lg ${
        credits > 0 ? 'border-lab-yellow/80 bg-lab-yellow/15 text-lab-yellow' : 'border-lab-orange bg-lab-orange/20 text-orange-200'
      }`}
      title="קרדיטים: כל ציור של ה-AI עולה קרדיט"
      aria-label={`יש לך ${credits} קרדיטים`}
    >
      <span aria-hidden>🪙</span>
      {credits}
    </span>
  );
}

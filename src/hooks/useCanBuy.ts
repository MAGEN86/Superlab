import { useEffect, useState } from 'react';
import { canBuyCredits, inPlayApp } from '../services/billing';

/** The last answer – a pop-over opened again knows it at once (no flash of the wrong button). */
let known: boolean | null = null;

/**
 * True inside the Play app when credits can be bought (then "🛒 buy" is the ONLY way – no "🙋 ask"),
 * false elsewhere, null while still checking (show neither, so the Play app never flashes "🙋 ask").
 */
export function useCanBuy(): boolean | null {
  const [canBuy, setCanBuy] = useState<boolean | null>(known);
  useEffect(() => {
    let live = true;
    void canBuyCredits().then((yes) => {
      known = yes;
      if (live) setCanBuy(yes);
    });
    return () => {
      live = false;
    };
  }, []);
  return canBuy;
}

/** "🙋 ask the lab manager" is offered: only outside the Play app, once we know buying is not possible here. */
export function useCanAsk(): boolean {
  const canBuy = useCanBuy();
  return canBuy === false && !inPlayApp();
}

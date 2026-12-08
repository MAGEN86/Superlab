import { useEffect, useState } from 'react';
import { canBuyCredits } from '../services/billing';

/** True inside the Play app when credits can be bought (then "🙋 ask for credits" becomes a quiet second choice). */
export function useCanBuy(): boolean {
  const [canBuy, setCanBuy] = useState(false);
  useEffect(() => {
    let live = true;
    void canBuyCredits().then((yes) => live && setCanBuy(yes));
    return () => {
      live = false;
    };
  }, []);
  return canBuy;
}

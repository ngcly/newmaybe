import { useState } from 'react';
import { DAILY_FREE_LIMIT } from '../constants';

const key = 'newmaybe_free_turns_limit';
function count() {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null');
    if (
      data?.date === new Date().toDateString() &&
      Number.isSafeInteger(data.count) &&
      data.count >= 0
    )
      return data.count as number;
    return 0;
  } catch {
    return 0;
  }
}
export function useFreeTurns() {
  const [used, setUsed] = useState(count);
  return {
    freeTurnsLeft: Math.max(0, DAILY_FREE_LIMIT - used),
    available: () => count() < DAILY_FREE_LIMIT,
    decrementFreeTurns: () => {
      const next = count() + 1;
      setUsed(next);
      try {
        localStorage.setItem(key, JSON.stringify({ date: new Date().toDateString(), count: next }));
      } catch {
        /* Worker rate limits remain in effect. */
      }
    },
  };
}

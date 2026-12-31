import { useEffect, useRef, useState } from 'react';
import { DAILY_FREE_LIMIT } from '../constants';

const key = 'newmaybe_free_turns_limit';
const today = () => new Date().toDateString();
interface Counter {
  date: string;
  count: number;
}
function read(memory?: Counter): Counter {
  const date = today();
  let count = memory?.date === date ? memory.count : 0;
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null');
    if (data?.date === date && Number.isSafeInteger(data.count) && data.count >= 0)
      count = Math.max(count, data.count);
  } catch {
    // Keep counting in memory when the browser cannot persist the counter.
  }
  return { date, count };
}

export type ReserveTurn = (signal: AbortSignal) => (completed: boolean) => void;

export function useFreeTurns() {
  const [current, setCurrent] = useState(() => read());
  const counter = useRef(current);
  const pending = useRef(0);
  useEffect(() => {
    const sync = () => {
      counter.current = read(counter.current);
      setCurrent(counter.current);
    };
    let timer: number;
    const nextDay = () => {
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      timer = window.setTimeout(
        () => {
          sync();
          nextDay();
        },
        midnight.getTime() - Date.now() + 50,
      );
    };
    nextDay();
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

  // Chat and Capture Pad may run concurrently. Never charge a cancelled or failed request.
  const reserveFreeTurn: ReserveTurn = (signal) => {
    signal.throwIfAborted();
    const start = read(counter.current);
    if (start.count >= DAILY_FREE_LIMIT)
      throw Error('本机今天的免费次数已用完，明天可继续。也可以在设置中切换到自己的模型。');
    if (start.count + pending.current >= DAILY_FREE_LIMIT)
      throw Error('最后一次免费请求正在处理，请等它结束后再试。');
    pending.current++;
    let settled = false;
    const cancel = () => finish(false);
    const finish = (completed: boolean) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', cancel);
      pending.current--;
      if (!completed) return;
      const next = read(counter.current);
      next.count++;
      counter.current = next;
      setCurrent(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // The Worker still enforces service limits.
      }
    };
    signal.addEventListener('abort', cancel, { once: true });
    return finish;
  };
  return { freeTurnsLeft: Math.max(0, DAILY_FREE_LIMIT - current.count), reserveFreeTurn };
}

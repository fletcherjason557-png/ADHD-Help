import { useEffect, useState } from 'react';

type Listener = (nowMs: number) => void;

const listeners = new Set<Listener>();
let intervalId: number | null = null;
let visibilityBound = false;

function broadcastNow() {
  const now = Date.now();
  listeners.forEach((listener) => listener(now));
}

function handleVisibilityChange() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    broadcastNow();
  }
}

function startSharedTicker() {
  if (typeof window === 'undefined') return;
  if (intervalId === null) {
    intervalId = window.setInterval(broadcastNow, 60_000);
  }
  if (!visibilityBound && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    visibilityBound = true;
  }
}

function stopSharedTickerIfIdle() {
  if (listeners.size > 0) return;
  if (intervalId !== null && typeof window !== 'undefined') {
    window.clearInterval(intervalId);
    intervalId = null;
  }
  if (visibilityBound && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    visibilityBound = false;
  }
}

/**
 * Shared 1-minute clock ticker so deadline countdown badges refresh smoothly
 * across the entire app using a single interval.
 */
export function useMinuteNow(): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const listener: Listener = (next) => setNowMs(next);
    listeners.add(listener);
    startSharedTicker();
    return () => {
      listeners.delete(listener);
      stopSharedTickerIfIdle();
    };
  }, []);

  return nowMs;
}

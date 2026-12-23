import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

// One timer shared by every subscribed component; it runs only while something is subscribed.
let tick = 0;
const listeners = new Set<() => void>();
let stop: (() => void) | undefined;

function start() {
  const update = () => {
    tick++;
    listeners.forEach((l) => l());
  };
  const timer = setInterval(update, 30_000);
  // Timers pause in the background, so catch up when the app is opened again.
  const sub = AppState.addEventListener('change', (state) => state === 'active' && update());
  return () => {
    clearInterval(timer);
    sub.remove();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  stop ??= start();
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    stop?.();
    stop = undefined;
  };
}

/** Re-renders the component every 30 s and when the app returns to the foreground, for labels that depend on the time ("hôm nay", "Còn 5 phút"). */
export const useClock = () => {
  useSyncExternalStore(subscribe, () => tick);
};

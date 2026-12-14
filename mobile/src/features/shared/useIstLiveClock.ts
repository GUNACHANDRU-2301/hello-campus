import { useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { getIstNowParts, getMsUntilNextIstMinute, type IstClockParts } from './istClock';

export interface UseIstLiveClockOptions {
  readonly onForeground?: (now: Date, ist: IstClockParts) => void;
  readonly onDateChange?: (nextDateStr: string, now: Date) => void;
}

/**
 * Provides an automatic Asia/Kolkata clock aligned to minute boundaries plus
 * immediate `AppState` foreground refresh and proper listener/timer cleanup.
 */
export function useIstLiveClock(options: UseIstLiveClockOptions = {}): {
  readonly now: Date;
  readonly ist: IstClockParts;
} {
  const [now, setNow] = useState<Date>(() => new Date());
  const callbacksRef = useRef(options);
  useEffect(() => {
    callbacksRef.current = options;
  });

  const initialIst = getIstNowParts(now);
  const lastDateRef = useRef<string>(initialIst.dateStr);
  const initialAppState: AppStateStatus =
    (AppState?.currentState as AppStateStatus | undefined) ?? 'active';
  const appStateRef = useRef<AppStateStatus>(initialAppState);

  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    const syncClock = (notifyForeground: boolean) => {
      if (!active) return;
      const current = new Date();
      const parts = getIstNowParts(current);
      setNow(current);

      if (notifyForeground) {
        lastDateRef.current = parts.dateStr;
        callbacksRef.current.onForeground?.(current, parts);
      } else if (parts.dateStr !== lastDateRef.current) {
        lastDateRef.current = parts.dateStr;
        callbacksRef.current.onDateChange?.(parts.dateStr, current);
      }
    };

    const scheduleNextTick = () => {
      if (!active) return;
      if (timerId !== null) {
        clearTimeout(timerId);
      }
      const delay = getMsUntilNextIstMinute(new Date());
      timerId = setTimeout(() => {
        syncClock(false);
        scheduleNextTick();
      }, delay);
    };

    scheduleNextTick();

    const sub =
      typeof AppState?.addEventListener === 'function'
        ? AppState.addEventListener('change', (nextState: AppStateStatus) => {
            const prevState = appStateRef.current;
            appStateRef.current = nextState;
            if (prevState !== 'active' && nextState === 'active') {
              syncClock(true);
              scheduleNextTick();
            }
          })
        : null;

    return () => {
      active = false;
      if (timerId !== null) {
        clearTimeout(timerId);
      }
      sub?.remove();
    };
  }, []);

  return { now, ist: initialIst };
}

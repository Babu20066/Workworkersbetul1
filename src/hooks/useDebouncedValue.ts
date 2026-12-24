import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Returns a debounced copy of `value` that only updates after `delayMs` ms
 * of inactivity. Ideal for keeping search inputs, filters, and live validation
 * responsive at 60 FPS without firing heavy work on every keystroke.
 */
export function useDebouncedValue<T>(value: T, delayMs = 320): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debounced;
}

/**
 * Returns a stable debounced callback with an explicit `.cancel()` and `.flush()`
 * helper so components can defer expensive parent state syncs while typing and
 * flush immediately on blur or submit.
 */
export function useDebouncedCallback<TArgs extends unknown[]>(
  callback: (...args: TArgs) => void,
  delayMs = 300
): {
  (...args: TArgs): void;
  cancel: () => void;
  flush: () => void;
} {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  const timerRef = useRef<number>(0);
  const pendingArgsRef = useRef<TArgs | null>(null);

  const cancel = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = 0;
    }
    pendingArgsRef.current = null;
  }, []);

  const flush = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = 0;
    }
    const args = pendingArgsRef.current;
    pendingArgsRef.current = null;
    if (args) {
      callbackRef.current(...args);
    }
  }, []);

  const debounced = useCallback(
    (...args: TArgs) => {
      pendingArgsRef.current = args;
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = 0;
        const pending = pendingArgsRef.current;
        pendingArgsRef.current = null;
        if (pending) {
          callbackRef.current(...pending);
        }
      }, delayMs);
    },
    [delayMs]
  ) as ((...args: TArgs) => void) & { cancel: () => void; flush: () => void };

  debounced.cancel = cancel;
  debounced.flush = flush;

  useEffect(() => cancel, [cancel]);

  return debounced;
}

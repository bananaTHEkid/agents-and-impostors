import { useCallback, useEffect, useRef, useState } from 'react';

/** Sperrt einen Knopf, solange seine Aktion läuft. */
export function usePending(): [boolean, (action: () => Promise<void>) => Promise<void>] {
  const [pending, setPending] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const run = useCallback(async (action: () => Promise<void>) => {
    setPending(true);
    try {
      await action();
    } finally {
      if (mounted.current) setPending(false);
    }
  }, []);

  return [pending, run];
}

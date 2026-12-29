import { useEffect } from 'react';

/**
 * Lässt den Bildschirm an, solange man in einer Lobby ist. Gesperrte Handys
 * verlieren sonst mitten im Gespräch die Verbindung. Browser ohne diese
 * Funktion spielen normal weiter und verbinden sich nach dem Entsperren neu.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;

    // Der Browser hebt die Sperre auf, sobald die Seite in den Hintergrund geht.
    const hold = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped) void next.release();
        else lock = next;
      } catch {
        // Zum Beispiel im Stromsparmodus nicht erlaubt.
      }
    };

    void hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, [active]);
}

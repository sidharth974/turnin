import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

/**
 * Over-the-air updates: whenever the app returns to the foreground, look for a newer JS bundle
 * published by CI, download it and reload into it. No-op in development and in builds without updates.
 */
export function useAutoUpdate() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let busy = false;
    const sync = async () => {
      if (busy) return;
      busy = true;
      try {
        const check = await Updates.checkForUpdateAsync();
        if (check.isAvailable) {
          await Updates.fetchUpdateAsync();
          await Updates.reloadAsync();
        }
      } catch {
        // Offline or the update server is unreachable: keep running the current bundle.
      } finally {
        busy = false;
      }
    };
    // Check at launch too (the bundle is also fetched in the background by expo-updates itself, but that only takes
    // effect on the next launch), whenever the app returns to the foreground, and every 30 minutes while open.
    const t = setTimeout(() => void sync(), 2000);
    const every = setInterval(() => void sync(), 30 * 60 * 1000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void sync();
    });
    return () => {
      clearTimeout(t);
      clearInterval(every);
      sub.remove();
    };
  }, []);
}

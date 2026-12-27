import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

/** Web only: Ctrl/Cmd + Enter runs `onSubmit` while `active` (composers). No-op on native. */
export function useSubmitShortcut(active: boolean, onSubmit: () => void) {
  const ref = useRef(onSubmit);
  useEffect(() => {
    ref.current = onSubmit;
  }, [onSubmit]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !active || typeof document === 'undefined') return;
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        ref.current();
      }
    };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, [active]);
}

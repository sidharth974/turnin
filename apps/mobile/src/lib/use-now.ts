import { useEffect, useState } from 'react';

/** Current time in ms, refreshed every `everyMs` (default 30 s) so countdown labels stay live. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

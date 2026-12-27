import { useLayoutEffect, useRef, type MutableRefObject } from 'react';

/** Always-current ref to a value, updated after commit (safe to read from callbacks and timers). */
export function useLatest<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

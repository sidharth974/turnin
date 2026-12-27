import { BREAKPOINT_WIDE } from '@/theme/tokens';

export type Breakpoint = 'narrow' | 'wide';

/** narrow < 900 px, wide >= 900 px (pure; the hook lives in components/ui/layout.tsx). */
export function breakpointFor(width: number): Breakpoint {
  return width >= BREAKPOINT_WIDE ? 'wide' : 'narrow';
}

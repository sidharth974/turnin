import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useBreakpoint } from '@/components/ui/layout';
import { PadContext } from '@/components/ui/primitives';

const PANE_PAD = 24;

/**
 * Wide: two panes side by side (`ratio` = left flex, right is 1). Each pane re-scopes the row bleed to 24 px so list
 * dividers and hover tints never run into the neighbouring pane. Narrow: stacked, rows stay edge to edge.
 */
export function TwoPane({ left, right, ratio = 1.4, gap = 32 }: { left: ReactNode; right: ReactNode; ratio?: number; gap?: number }) {
  const { isWide } = useBreakpoint();
  if (!isWide) {
    return (
      <View style={{ gap }}>
        {left}
        {right}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 72 }}>
      <PadContext.Provider value={PANE_PAD}>
        <View style={{ flex: ratio, minWidth: 0, gap }}>{left}</View>
      </PadContext.Provider>
      <PadContext.Provider value={PANE_PAD}>
        <View style={{ flex: 1, minWidth: 0, gap }}>{right}</View>
      </PadContext.Provider>
    </View>
  );
}

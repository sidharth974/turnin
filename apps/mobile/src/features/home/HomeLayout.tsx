import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useBreakpoint } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { HAIRLINE } from '@/components/ui/primitives';
import { useTheme } from '@/theme/theme-provider';

/**
 * Home page frame. Narrow: one column, `main` then `rail`. Wide: main column (flex, ~680) and a 320 px right rail separated
 * by a hairline, both starting at the same top edge. Every block of both columns shares its column's left edge.
 * `index` of the first FadeRise is passed so staggering continues across columns.
 */
export function HomeLayout({ main, rail }: { main: ReactNode; rail?: ReactNode }) {
  const { isWide } = useBreakpoint();
  const { colors } = useTheme();
  if (!isWide || !rail) {
    return (
      <View style={{ gap: 36 }}>
        {main}
        {rail}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      <View style={{ flex: 1, minWidth: 0, maxWidth: 700, gap: 36, paddingRight: 48 }}>{main}</View>
      <View style={{ width: 360, flexShrink: 0, gap: 36, paddingLeft: 40, borderLeftWidth: HAIRLINE, borderLeftColor: colors.divider }}>{rail}</View>
    </View>
  );
}

/** A staggered block of the home page. */
export function HomeBlock({ index, children }: { index: number; children: ReactNode }) {
  return <FadeRise index={index}>{children}</FadeRise>;
}

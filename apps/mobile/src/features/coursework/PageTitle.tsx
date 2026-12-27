import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useBreakpoint } from '@/components/ui/layout';
import { Text } from '@/components/ui/text';

/** Airy page title for tab-root screens: 48/300 on wide (phone keeps the scaffold header at 32/300), muted subtitle, lots of space below. */
export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  const { isWide } = useBreakpoint();
  if (!isWide) {
    return subtitle ? (
      <Text variant="body" color="muted" style={{ marginTop: -8 }}>
        {subtitle}
      </Text>
    ) : null;
  }
  return (
    <View style={{ paddingTop: 40, paddingBottom: 16, flexDirection: 'row', alignItems: 'flex-start' }}>
      <View style={{ flex: 1, gap: 12 }}>
        <Text variant="hero" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text size={17} lineHeight={26} color="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

import { View } from 'react-native';

import { Skeleton } from '@/components/ui/feedback';
import { Text } from '@/components/ui/text';

/** Date line, one greeting (28/300) and one summary sentence. `summary` undefined = still loading (skeleton line). */
export function HomeHeader({ greeting, summary, now }: { greeting: string; summary: string | null | undefined; now: number }) {
  const date = new Date(now).toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <View style={{ gap: 6 }}>
      <Text variant="meta" color="muted">
        {date}
      </Text>
      <Text variant="screenTitle" accessibilityRole="header">
        {greeting}
      </Text>
      {summary === undefined ? <Skeleton width={220} height={14} style={{ marginTop: 6 }} /> : <Text size={14} lineHeight={20} color="muted">{summary ?? "You're all caught up"}</Text>}
    </View>
  );
}

import { Flame } from 'lucide-react-native';
import { Animated, View } from 'react-native';

import { useBump } from '@/components/ui/motion';
import { Card } from '@/components/ui/primitives';
import { Skeleton } from '@/components/ui/feedback';
import { Text } from '@/components/ui/text';
import { useEngagementStats } from '@/lib/api/engagement';
import { streakMessage } from '@/lib/engagement';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/**
 * On-time streak. Pass `current`/`best` to render without a request, or omit both and the card reads `v_my_stats`
 * itself. Squashes gently when the streak grows. Renders nothing if the stats cannot be loaded.
 */
export function StreakCard({ current, best, onPress, feature }: { current?: number; best?: number; onPress?: () => void; feature?: boolean }) {
  const { colors } = useTheme();
  const provided = current !== undefined;
  const q = useEngagementStats(!provided);
  const cur = provided ? current : (q.data?.streak_current ?? 0);
  const top = provided ? (best ?? current) : (q.data?.streak_best ?? 0);
  const bump = useBump(cur);
  if (!provided && q.isLoading) return <Skeleton height={84} round={radius.card} />;
  if (!provided && !q.data) return null;
  return (
    <Card variant={feature ? 'feature' : 'flat'} onPress={onPress} accessibilityLabel={`${cur} day streak. ${streakMessage(cur, top)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Animated.View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: cur > 0 ? colors.accentSoft : colors.surface2, transform: [{ scaleX: bump.scaleX }, { scaleY: bump.scaleY }] }}>
        <Flame size={26} color={cur > 0 ? colors.accentInk : colors.muted} strokeWidth={1.9} />
      </Animated.View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text size={22} weight="bold" accessibilityRole="header">
          {cur} {cur === 1 ? 'day' : 'days'}
        </Text>
        <Text variant="meta" color="muted">
          {streakMessage(cur, top)}
        </Text>
      </View>
    </Card>
  );
}

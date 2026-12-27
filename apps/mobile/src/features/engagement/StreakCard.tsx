
import { Skeleton } from '@/components/ui/feedback';
import { FadeRise } from '@/components/ui/motion';
import { Card } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useEngagementStats } from '@/lib/api/engagement';
import { streakMessage } from '@/lib/engagement';
import { radius } from '@/theme/tokens';

/**
 * On-time streak: a big light number and one quiet line, no icon disc. Pass `current`/`best` to render without a
 * request, or omit both and it reads `v_my_stats`. Renders nothing if the stats cannot be loaded.
 */
export function StreakCard({ current, best, onPress, feature }: { current?: number; best?: number; onPress?: () => void; feature?: boolean }) {
  const provided = current !== undefined;
  const q = useEngagementStats(!provided);
  const cur = provided ? current : (q.data?.streak_current ?? 0);
  const top = provided ? (best ?? current) : (q.data?.streak_best ?? 0);
  if (!provided && q.isLoading) return <Skeleton height={84} round={radius.card} />;
  if (!provided && !q.data) return null;
  return (
    <FadeRise>
      <Card variant={feature ? 'feature' : 'flat'} onPress={onPress} accessibilityLabel={`${cur} day streak. ${streakMessage(cur, top)}`} style={{ gap: 4 }}>
        <Text size={32} weight="light" accessibilityRole="header">
          {cur} {cur === 1 ? 'day' : 'days'}
        </Text>
        <Text variant="meta" color="muted">
          {streakMessage(cur, top)}
        </Text>
      </Card>
    </FadeRise>
  );
}

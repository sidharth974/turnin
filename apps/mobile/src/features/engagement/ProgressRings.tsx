import { View } from 'react-native';

import { Skeleton } from '@/components/ui/feedback';
import { Card } from '@/components/ui/primitives';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Text } from '@/components/ui/text';
import { useEngagementProgress, useEngagementStats } from '@/lib/api/engagement';
import { ringSpecs } from '@/lib/engagement';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/**
 * Three rings: on-time rate, average score, course progress. Pass any of `onTimeRate` (0..1), `avgScorePct` (0..100),
 * `progress` (0..1) to skip the request for that value; with no props the component reads `v_my_stats` and
 * `v_course_progress` (progress = mean over your courses). Renders nothing when there is no data at all.
 */
export function ProgressRings({ onTimeRate, avgScorePct, progress }: { onTimeRate?: number | null; avgScorePct?: number | null; progress?: number | null }) {
  const { colors } = useTheme();
  const needStats = onTimeRate === undefined || avgScorePct === undefined;
  const stats = useEngagementStats(needStats);
  const prog = useEngagementProgress(progress === undefined);
  if ((needStats && stats.isLoading) || (progress === undefined && prog.isLoading)) return <Skeleton height={132} round={radius.card} />;
  const rows = prog.data ?? [];
  const meanProgress = progress !== undefined ? progress : rows.length > 0 ? rows.reduce((a, r) => a + r.progress, 0) / rows.length : null;
  const specs = ringSpecs({
    on_time_rate: onTimeRate !== undefined ? onTimeRate : (stats.data?.on_time_rate ?? null),
    avg_score_pct: avgScorePct !== undefined ? avgScorePct : (stats.data?.avg_score_pct ?? null),
    progress: meanProgress,
  });
  if (needStats && !stats.data && meanProgress == null) return null;
  const color = { on_time: colors.status.submitted, score: colors.status.graded, progress: colors.accent };
  return (
    <Card style={{ flexDirection: 'row', justifyContent: 'space-around', gap: 8 }} accessibilityLabel={specs.map((s) => `${s.label} ${s.display}`).join(', ')}>
      {specs.map((s) => (
        <View key={s.key} style={{ alignItems: 'center', gap: 8 }}>
          <ProgressRing progress={s.value} size={72} stroke={8} color={color[s.key]} label={`${s.label} ${s.display}`}>
            <Text size={15} weight="bold">
              {s.display}
            </Text>
          </ProgressRing>
          <Text variant="caption" color="muted">
            {s.label}
          </Text>
        </View>
      ))}
    </Card>
  );
}

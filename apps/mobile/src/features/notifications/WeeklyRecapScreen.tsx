import { CalendarRange, Sparkles } from 'lucide-react-native';
import { View } from 'react-native';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { Row, ScreenScaffold, Section } from '@/components/ui/layout';
import { ProgressRings } from '@/features/engagement/ProgressRings';
import { StreakCard } from '@/features/engagement/StreakCard';
import { useWeeklyRecap } from '@/lib/api/notifications';
import { parseWeeklyRecap } from '@/lib/engagement';
import { dayLabel } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';

/** `/weekly-recap`: the `weekly_recap()` summary (stats grid + highlights) with streak and progress rings for students. */
export function WeeklyRecapScreen() {
  const { me } = useProfile();
  const q = useWeeklyRecap();
  const recap = q.data ? parseWeeklyRecap(q.data) : null;
  const range = recap?.weekStart && recap.weekEnd ? `${dayLabel(new Date(recap.weekStart))} to ${dayLabel(new Date(recap.weekEnd))}` : undefined;

  let body;
  if (q.isLoading) body = <SkeletonRows count={4} />;
  else if (q.isError && !q.data) body = <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  else if (!recap || recap.empty) body = <EmptyState icon={CalendarRange} title="Nothing to recap yet" message="Once you submit work or get grades this week, your summary appears here." />;
  else {
    body = (
      <View style={{ gap: 24 }}>
        <Section>
          {recap.stats.map((s) => (
            <Row key={s.key} title={s.label} secondary={s.hint || undefined} value={String(s.value)} accessibilityLabel={`${s.label}: ${s.value}${s.hint ? `. ${s.hint}` : ''}`} />
          ))}
        </Section>
        {recap.highlights.length > 0 ? (
          <Section title="Highlights">
            {recap.highlights.map((h) => (
              <Row key={h} icon={Sparkles} title={h} />
            ))}
          </Section>
        ) : null}
      </View>
    );
  }

  return (
    <ScreenScaffold title="Weekly recap" subtitle={range} back width="narrow" onRefresh={() => void q.refetch()} refreshing={q.isRefetching && !q.isLoading}>
      {body}
      {me?.role === 'student' ? (
        <>
          <StreakCard feature />
          <ProgressRings />
        </>
      ) : null}
    </ScreenScaffold>
  );
}

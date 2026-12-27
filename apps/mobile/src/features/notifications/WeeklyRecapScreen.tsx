import { CalendarRange, Sparkles } from 'lucide-react-native';
import { View } from 'react-native';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { ScreenScaffold, Section } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { Card } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { ProgressRings } from '@/features/engagement/ProgressRings';
import { StreakCard } from '@/features/engagement/StreakCard';
import { useWeeklyRecap } from '@/lib/api/notifications';
import { parseWeeklyRecap } from '@/lib/engagement';
import { dayLabel } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';

/** `/weekly-recap`: the `weekly_recap()` summary (stats grid + highlights) with streak and progress rings for students. */
export function WeeklyRecapScreen() {
  const { colors } = useTheme();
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
      <View style={{ gap: 16 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {recap.stats.map((s, i) => (
            <FadeRise key={s.key} index={i} style={{ flexGrow: 1, flexBasis: 150 }}>
              <Card style={{ gap: 2 }} accessibilityLabel={`${s.label}: ${s.value}${s.hint ? `. ${s.hint}` : ''}`}>
                <Text size={28} weight="bold">
                  {s.value}
                </Text>
                <Text size={14} weight="medium">
                  {s.label}
                </Text>
                {s.hint ? (
                  <Text variant="caption" color="muted">
                    {s.hint}
                  </Text>
                ) : null}
              </Card>
            </FadeRise>
          ))}
        </View>
        {recap.highlights.length > 0 ? (
          <Section title="Highlights" card={false}>
            {recap.highlights.map((h) => (
              <Card key={h} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <Sparkles size={18} strokeWidth={1.9} color={colors.accentInk} />
                <Text variant="body" style={{ flex: 1 }}>
                  {h}
                </Text>
              </Card>
            ))}
          </Section>
        ) : null}
      </View>
    );
  }

  return (
    <ScreenScaffold title="Weekly recap" subtitle={range} back width="reading" onRefresh={() => void q.refetch()} refreshing={q.isRefetching && !q.isLoading}>
      {body}
      {me?.role === 'student' ? (
        <>
          <StreakCard />
          <ProgressRings />
        </>
      ) : null}
    </ScreenScaffold>
  );
}

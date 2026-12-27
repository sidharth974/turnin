import { useRouter } from 'expo-router';
import { CalendarClock, Flame, Plus, Target, TrendingUp } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '@/components/ui/feedback';
import { FadeRise } from '@/components/ui/motion';
import { Row, ScreenScaffold, Section, useBreakpoint } from '@/components/ui/layout';
import { Button, Card } from '@/components/ui/primitives';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Text } from '@/components/ui/text';
import { StudentAssignmentRow } from '@/features/coursework/AssignmentRowItem';
import { JoinCourseSheet } from '@/features/student/JoinCourseSheet';
import { courseColor, groupDue, OPEN_STATUSES } from '@/lib/agenda';
import { useAgenda, useMyStats } from '@/lib/api/agenda';
import { useAllAssignments } from '@/lib/api/assignments';
import { useCourseProgress } from '@/lib/api/grading';
import { useCourseList } from '@/lib/api/posts';
import { dayLabel, percent, plural, timeLabel } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

function Stat({ icon: Icon, label, value, hint }: { icon: typeof Flame; label: string; value: string; hint?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 120, gap: 2 }} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon size={15} color={colors.muted} strokeWidth={1.9} />
        <Text variant="caption" color="muted">
          {label}
        </Text>
      </View>
      <Text size={24} weight="bold">
        {value}
      </Text>
      {hint ? (
        <Text variant="caption" color="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** "Today": what is due, how I am doing, course progress, the next few days. */
export function StudentHomeScreen() {
  const router = useRouter();
  const { me } = useProfile();
  const { colors } = useTheme();
  const { isWide } = useBreakpoint();
  const assignments = useAllAssignments();
  const stats = useMyStats();
  const courses = useCourseList();
  const progress = useCourseProgress();
  const agenda = useAgenda();
  const [join, setJoin] = useState(false);
  const [now] = useState(() => Date.now());
  const colorOf = useMemo(() => new Map((courses.data ?? []).map((c) => [c.id, c.color])), [courses.data]);

  const due = useMemo(() => (assignments.data ?? []).filter((a) => a.status === 'published' && a.due_at && a.my_status && OPEN_STATUSES.has(a.my_status)), [assignments.data]);
  const groups = groupDue(due, (a) => a.due_at).filter((g) => g.bucket !== 'later' || due.length <= 6);
  const upcoming = useMemo(() => (agenda.data ?? []).filter((x) => new Date(x.ends_at ?? x.at).getTime() >= now).slice(0, 8), [agenda.data, now]);
  const refresh = () => {
    void assignments.refetch();
    void stats.refetch();
    void courses.refetch();
    void progress.refetch();
    void agenda.refetch();
  };
  const first = (me?.full_name ?? '').split(' ')[0];

  const duePart = assignments.isLoading ? (
    <SkeletonRows />
  ) : assignments.isError ? (
    <ErrorState error={assignments.error} onRetry={() => void assignments.refetch()} />
  ) : due.length === 0 ? (
    <EmptyState title={(courses.data ?? []).length === 0 ? 'No courses yet' : 'Nothing due'} message={(courses.data ?? []).length === 0 ? 'Your professor adds you by email or phone. Sign in with the one they have on the roster and your courses appear here on their own.' : 'You are all caught up. Enjoy it.'} action={(courses.data ?? []).length === 0 ? <Button label="Have a join code?" variant="secondary" icon={Plus} onPress={() => setJoin(true)} /> : undefined} />
  ) : (
    <View style={{ gap: 16 }}>
      {groups.map((g, gi) => (
        <FadeRise key={g.bucket} index={gi}>
          <Section title={g.label}>
            {g.items.slice(0, 8).map((a) => (
              <StudentAssignmentRow key={a.id} a={a} color={colorOf.get(a.course_id)} />
            ))}
          </Section>
        </FadeRise>
      ))}
    </View>
  );

  const s = stats.data;
  const side = (
    <View style={{ gap: 16, flex: isWide ? 1 : undefined }}>
      <Card style={{ gap: 14 }}>
        {stats.isLoading ? (
          <Skeleton height={60} />
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
              <Stat icon={Flame} label="Streak" value={`${s?.streak_current ?? 0}`} hint={s && s.streak_best > 0 ? `best ${s.streak_best}` : 'on-time days'} />
              <Stat icon={Target} label="On time" value={s && s.submitted_total > 0 ? percent(s.on_time_rate) : '-'} hint={s ? `${s.submitted_total} submitted` : undefined} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
              <Stat icon={TrendingUp} label="Average" value={s?.avg_score_pct != null ? `${Math.round(s.avg_score_pct)}%` : '-'} hint="graded work" />
              <Stat icon={CalendarClock} label="Due this week" value={`${s?.due_this_week ?? 0}`} />
            </View>
          </>
        )}
      </Card>

      {(courses.data ?? []).length > 0 ? (
        <Section title="Course progress" card={false}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {(courses.data ?? []).map((c) => {
              const p = progress.data?.find((x) => x.course_id === c.id);
              return (
                <Card key={c.id} onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })} accessibilityLabel={`${c.code} progress ${percent(p?.progress ?? 0)}`} style={{ width: 128, alignItems: 'center', gap: 8, paddingVertical: 14 }}>
                  <ProgressRing progress={p?.progress ?? 0} size={64} stroke={7} color={courseColor(c.color, c.code)} label={`${c.code} progress`} />
                  <Text size={13} weight="semibold" numberOfLines={1}>
                    {c.code}
                  </Text>
                  <Text variant="caption" color="muted" numberOfLines={1}>
                    {p ? `${p.submitted_count}/${p.total_assignments} done` : 'No work yet'}
                  </Text>
                </Card>
              );
            })}
          </ScrollView>
        </Section>
      ) : null}

      <Section title="Coming up" card={upcoming.length > 0}>
        {upcoming.length === 0 ? (
          <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, padding: 16 }}>
            <Text variant="meta" color="muted">
              No deadlines or classes scheduled.
            </Text>
          </View>
        ) : (
          upcoming.slice(0, 5).map((x) => (
            <Row
              key={`${x.kind}-${x.ref_id}`}
              title={x.title}
              secondary={`${x.course_code} · ${dayLabel(new Date(x.at))} ${timeLabel(new Date(x.at))}`}
              onPress={() => (x.kind === 'assignment_due' ? router.push({ pathname: '/assignment/[id]', params: { id: x.ref_id } }) : router.push({ pathname: '/course/[id]', params: { id: x.course_id } }))}
            />
          ))
        )}
      </Section>
      {s && s.open_doubts > 0 ? (
        <Text variant="caption" color="muted" align="center">
          You have {plural(s.open_doubts, 'open doubt')}.
        </Text>
      ) : null}
    </View>
  );

  return (
    <ScreenScaffold title={first ? `Hi, ${first}` : 'Today'} subtitle={s && s.due_this_week > 0 ? `${plural(s.due_this_week, 'thing')} due this week` : undefined} tabRoot width="wide" onRefresh={refresh} refreshing={assignments.isRefetching}>
      <View style={{ flexDirection: isWide ? 'row' : 'column', gap: 20, alignItems: 'flex-start' }}>
        <View style={{ flex: isWide ? 1.4 : undefined, width: isWide ? undefined : '100%', gap: 16 }}>{duePart}</View>
        <View style={{ width: isWide ? undefined : '100%', flex: isWide ? 1 : undefined }}>{side}</View>
      </View>
      <JoinCourseSheet visible={join} onClose={() => setJoin(false)} />
    </ScreenScaffold>
  );
}

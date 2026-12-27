import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '@/components/ui/feedback';
import { CourseDot } from '@/components/ui/course';
import { FadeRise } from '@/components/ui/motion';
import { Row, ScreenScaffold, Section, useBreakpoint } from '@/components/ui/layout';
import { Button, Card } from '@/components/ui/primitives';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Text } from '@/components/ui/text';
import { StudentAssignmentRow } from '@/features/coursework/AssignmentRowItem';
import { JoinCourseSheet } from '@/features/student/JoinCourseSheet';
import { groupDue, OPEN_STATUSES } from '@/lib/agenda';
import { useAgenda, useMyStats } from '@/lib/api/agenda';
import { useAllAssignments } from '@/lib/api/assignments';
import { useCourseProgress } from '@/lib/api/grading';
import { useCourseList, type CourseFull } from '@/lib/api/posts';
import { dayLabel, percent, plural, timeLabel } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';
import { useCourseColor } from '@/theme/theme-provider';

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={{ flex: 1, minWidth: 90, gap: 2 }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="caption" color="muted">
        {label}
      </Text>
      <Text size={26} weight="bold">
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

function CourseProgressRow({ c, p, onPress }: { c: CourseFull; p?: { progress: number; submitted_count: number; total_assignments: number }; onPress: () => void }) {
  const cc = useCourseColor(c.color ?? c.id);
  return (
    <Row
      leading={
        <ProgressRing progress={p?.progress ?? 0} size={40} stroke={5} color={cc.solid} label={`${c.code} progress`}>
          <CourseDot color={c.color ?? c.id} size={8} />
        </ProgressRing>
      }
      title={c.code}
      secondary={c.title}
      value={p ? `${p.submitted_count}/${p.total_assignments} done` : 'No work yet'}
      onPress={onPress}
    />
  );
}

/** "Today": what is due, how I am doing, course progress, the next few days. Flat lists, no cards. */
export function StudentHomeScreen() {
  const router = useRouter();
  const { me } = useProfile();
  const { isWide } = useBreakpoint();
  const assignments = useAllAssignments();
  const stats = useMyStats();
  const courses = useCourseList();
  const progress = useCourseProgress();
  const agenda = useAgenda();
  const [join, setJoin] = useState(false);
  const [now] = useState(() => Date.now());
  const colorOf = useMemo(() => new Map((courses.data ?? []).map((c) => [c.id, c.color ?? c.id])), [courses.data]);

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
  const noCourses = (courses.data ?? []).length === 0;

  const duePart = assignments.isLoading ? (
    <SkeletonRows />
  ) : assignments.isError ? (
    <ErrorState error={assignments.error} onRetry={() => void assignments.refetch()} />
  ) : due.length === 0 ? (
    <EmptyState
      title={noCourses ? 'No courses yet' : 'Nothing due'}
      message={noCourses ? 'Your professor adds you by email or phone. Sign in with the one they have on the roster and your courses appear here on their own.' : 'You are all caught up. Enjoy it.'}
      action={noCourses ? <Button label="Have a join code?" variant="secondary" icon={Plus} onPress={() => setJoin(true)} /> : undefined}
    />
  ) : (
    <View style={{ gap: 24 }}>
      {groups.map((g, gi) => (
        <FadeRise key={g.bucket} index={gi}>
          <Section title={g.label} count={g.items.length}>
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
    <View style={{ gap: 24 }}>
      {stats.isLoading ? (
        <Skeleton height={60} />
      ) : (
        <Card variant="feature" style={{ flexDirection: 'row', gap: 16 }}>
          <Stat label="Streak" value={`${s?.streak_current ?? 0}`} hint={s && s.streak_best > 0 ? `best ${s.streak_best}` : 'on-time days'} />
          <Stat label="On time" value={s && s.submitted_total > 0 ? percent(s.on_time_rate) : '-'} hint={s ? `${s.submitted_total} submitted` : undefined} />
          <Stat label="Average" value={s?.avg_score_pct != null ? `${Math.round(s.avg_score_pct)}%` : '-'} hint="graded work" />
        </Card>
      )}

      {(courses.data ?? []).length > 0 ? (
        <Section title="Courses">
          {(courses.data ?? []).map((c) => (
            <CourseProgressRow key={c.id} c={c} p={progress.data?.find((x) => x.course_id === c.id)} onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })} />
          ))}
        </Section>
      ) : null}

      <Section title="Coming up" card={upcoming.length > 0}>
        {upcoming.length === 0 ? (
          <Text variant="meta" color="muted">
            No deadlines or classes scheduled.
          </Text>
        ) : (
          upcoming.slice(0, 5).map((x) => (
            <Row
              key={`${x.kind}-${x.ref_id}`}
              leading={<CourseDot color={colorOf.get(x.course_id) ?? x.course_id} size={12} style={{ marginHorizontal: 14 }} />}
              title={x.title}
              secondary={`${x.course_code} · ${dayLabel(new Date(x.at))} ${timeLabel(new Date(x.at))}`}
              onPress={() => (x.kind === 'assignment_due' ? router.push({ pathname: '/assignment/[id]', params: { id: x.ref_id } }) : router.push({ pathname: '/course/[id]', params: { id: x.course_id } }))}
            />
          ))
        )}
      </Section>
      {s && s.open_doubts > 0 ? (
        <Text variant="caption" color="muted">
          You have {plural(s.open_doubts, 'open doubt')}.
        </Text>
      ) : null}
    </View>
  );

  return (
    <ScreenScaffold title={first ? `Hi, ${first}` : 'Today'} subtitle={s && s.due_this_week > 0 ? `${plural(s.due_this_week, 'thing')} due this week` : undefined} tabRoot width="wide" onRefresh={refresh} refreshing={assignments.isRefetching}>
      <View style={{ flexDirection: isWide ? 'row' : 'column', gap: isWide ? 40 : 24, alignItems: 'flex-start' }}>
        <View style={{ flex: isWide ? 1.5 : undefined, width: isWide ? undefined : '100%' }}>{duePart}</View>
        <View style={{ width: isWide ? undefined : '100%', flex: isWide ? 1 : undefined }}>{side}</View>
      </View>
      <JoinCourseSheet visible={join} onClose={() => setJoin(false)} />
    </ScreenScaffold>
  );
}

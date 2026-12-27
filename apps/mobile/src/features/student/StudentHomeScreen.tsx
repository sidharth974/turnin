import { useRouter } from 'expo-router';
import { CalendarRange, CircleHelp, Plus, Scale } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { CourseDot } from '@/components/ui/course';
import { ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { ScreenScaffold, SectionHeader, useBreakpoint } from '@/components/ui/layout';
import { Button } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { AllClear } from '@/features/home/AllClear';
import { HomeHeader } from '@/features/home/HomeHeader';
import { HomeBlock, HomeLayout } from '@/features/home/HomeLayout';
import { CourseRow, HomeList, HomeRow } from '@/features/home/HomeRow';
import { WeekStrip } from '@/features/home/WeekStrip';
import { JoinCourseSheet } from '@/features/student/JoinCourseSheet';
import { OPEN_STATUSES } from '@/lib/agenda';
import { useMyStats } from '@/lib/api/agenda';
import { useAllAssignments } from '@/lib/api/assignments';
import { useCourseProgress } from '@/lib/api/grading';
import { useCourseList } from '@/lib/api/posts';
import { useRecentFeedback } from '@/lib/api/stats';
import { KIND_LABEL } from '@/lib/composer';
import { dueLabel, formatScore, plural, relativeTime } from '@/lib/format';
import { countByDay, dayKeyOf, weekDays } from '@/lib/home';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';

/** Student home: the next thing due, this week's strip, what is coming up, plus courses, recent feedback and doubts in the rail. */
export function StudentHomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { me } = useProfile();
  const { isWide } = useBreakpoint();
  const assignments = useAllAssignments();
  const stats = useMyStats();
  const courses = useCourseList();
  const progress = useCourseProgress();
  const feedback = useRecentFeedback(4);
  const [join, setJoin] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const list = useMemo(() => assignments.data ?? [], [assignments.data]);
  const courseList = useMemo(() => courses.data ?? [], [courses.data]);
  const colorOf = useMemo(() => new Map(courseList.map((c) => [c.id, c.color ?? c.id])), [courseList]);
  const due = useMemo(() => list.filter((a) => a.status === 'published' && a.due_at && a.my_status && OPEN_STATUSES.has(a.my_status)).sort((x, y) => new Date(x.due_at!).getTime() - new Date(y.due_at!).getTime()), [list]);
  const next = due[0];
  const week = useMemo(() => weekDays(now), [now]);
  const inWeek = useMemo(() => due.filter((a) => week.some((d) => d.key === dayKeyOf(a.due_at!))), [due, week]);
  const dayCounts = useMemo(() => countByDay(inWeek, (a) => a.due_at), [inWeek]);
  const comingBase = due.slice(1, 12);
  const coming = day ? due.filter((a) => dayKeyOf(a.due_at!) === day) : comingBase;
  const overdue = due.filter((a) => new Date(a.due_at!).getTime() < now).length;
  const openDoubts = stats.data?.open_doubts ?? 0;
  const first = (me?.full_name ?? '').split(' ')[0];
  const greeting = first ? `Hi, ${first}` : 'Welcome';
  const noCourses = !courses.isLoading && courseList.length === 0;
  const loading = assignments.isLoading || courses.isLoading;
  const summaryParts = [overdue > 0 ? `${overdue} overdue` : null, inWeek.length > 0 ? `${plural(inWeek.length, 'thing')} due this week` : null, openDoubts > 0 ? plural(openDoubts, 'open doubt') : null].filter(Boolean);
  const summary = loading ? undefined : noCourses ? 'Your courses will appear here' : summaryParts.length ? summaryParts.join(' · ') : "You're all caught up";
  const assignmentOf = useMemo(() => new Map(list.map((a) => [a.id, a])), [list]);
  const refresh = () => {
    void assignments.refetch();
    void stats.refetch();
    void courses.refetch();
    void feedback.refetch();
    void progress.refetch();
  };

  const upRow = (a: (typeof list)[number]) => (
    <HomeRow key={a.id} lead={<CourseDot color={colorOf.get(a.course_id) ?? a.course_id} size={8} />} title={a.title} secondary={`${a.course_code} · ${KIND_LABEL[a.kind]}`} value={dueLabel(a.due_at!, now)} onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })} />
  );

  const main = (
    <>
      <HomeBlock index={0}>
        <HomeHeader greeting={greeting} summary={summary} now={now} />
      </HomeBlock>
      {loading ? (
        <SkeletonRows count={3} />
      ) : assignments.isError ? (
        <ErrorState error={assignments.error} onRetry={() => void assignments.refetch()} />
      ) : noCourses ? (
        <HomeBlock index={1}>
          <View style={{ gap: 16 }}>
            <AllClear title="No courses yet" hint="Your professor adds you by email or phone. Sign in with the one on the roster and your courses appear here on their own." />
            <Button label="Have a join code?" variant="secondary" icon={Plus} onPress={() => setJoin(true)} />
          </View>
        </HomeBlock>
      ) : (
        <>
          {next ? (
            <HomeBlock index={1}>
              <View style={{ gap: 10 }}>
                <Text size={13} weight="medium" color="muted">
                  Next up
                </Text>
                <Text size={isWide ? 28 : 24} lineHeight={isWide ? 34 : 30} weight="light" accessibilityRole="header">
                  {next.title}
                </Text>
                <Text size={14} color={new Date(next.due_at!).getTime() < now ? 'danger' : 'muted'}>
                  {next.course_code} · {dueLabel(next.due_at!, now)}
                </Text>
                <View style={{ paddingTop: 6 }}>
                  <Button label="Open" onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: next.id } })} />
                </View>
              </View>
            </HomeBlock>
          ) : (
            <HomeBlock index={1}>
              <AllClear title="Nothing due this week" hint="Enjoy it. New work from your courses shows up here." />
            </HomeBlock>
          )}
          <HomeBlock index={2}>
            <View style={{ gap: 12 }}>
              <SectionHeader title="This week" count={inWeek.length || undefined} />
              <WeekStrip days={week} counts={dayCounts} selected={day} onSelect={setDay} />
              {coming.length > 0 ? (
                <HomeList>{coming.map(upRow)}</HomeList>
              ) : day || next ? (
                <Text variant="meta" color="muted">
                  {day ? 'Nothing due on this day.' : 'Nothing else coming up.'}
                </Text>
              ) : null}
            </View>
          </HomeBlock>
        </>
      )}
    </>
  );

  const rail = (
    <>
      <HomeBlock index={3}>
        <View style={{ gap: 12 }}>
          <SectionHeader title="Courses" action={courseList.length > 0 ? { label: 'All', onPress: () => router.push('/student/courses') } : undefined} />
          {courses.isLoading ? (
            <SkeletonRows count={2} />
          ) : courseList.length === 0 ? (
            <Text variant="meta" color="muted">
              Not in any course yet.
            </Text>
          ) : (
            <HomeList>
              {courseList.slice(0, 5).map((c) => {
                const p = progress.data?.find((x) => x.course_id === c.id);
                return <CourseRow key={c.id} color={c.color ?? c.id} code={c.code} title={c.title} secondary={p ? `${p.submitted_count}/${p.total_assignments} done` : plural(c.open_assignments, 'open assignment')} progress={p && p.total_assignments > 0 ? p.submitted_count / p.total_assignments : null} onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })} />;
              })}
            </HomeList>
          )}
          <View style={{ alignItems: 'flex-start', marginLeft: -14 }}>
            <Button label="Join with a code" variant="ghost" icon={Plus} onPress={() => setJoin(true)} />
          </View>
        </View>
      </HomeBlock>
      {(feedback.data ?? []).length > 0 ? (
        <HomeBlock index={4}>
          <View style={{ gap: 12 }}>
            <SectionHeader title="Recent feedback" />
            <HomeList>
              {(feedback.data ?? []).map((f) => {
                const a = assignmentOf.get(f.assignment_id);
                if (!a) return null;
                return <HomeRow key={f.id} lead={<CourseDot color={colorOf.get(a.course_id) ?? a.course_id} size={8} />} title={a.title} secondary={`${a.course_code} · ${relativeTime(f.grade_published_at, now)}`} value={f.score != null ? formatScore(f.score, a.points) : undefined} valueStrong onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })} />;
              })}
            </HomeList>
          </View>
        </HomeBlock>
      ) : null}
      {openDoubts > 0 ? (
        <HomeBlock index={5}>
          <HomeList>
            <HomeRow lead={<CircleHelp size={16} color={colors.muted} strokeWidth={1.5} />} title={`${plural(openDoubts, 'open doubt')}`} secondary="Waiting for an answer" onPress={() => router.push('/doubts')} />
          </HomeList>
        </HomeBlock>
      ) : null}
    </>
  );

  return (
    <ScreenScaffold title={isWide ? undefined : 'Home'} width="wide" gap={36} onRefresh={refresh} refreshing={assignments.isRefetching} menu={[{ label: 'Join a course', icon: Plus, onPress: () => setJoin(true) }, { label: 'Weekly recap', icon: CalendarRange, onPress: () => router.push('/weekly-recap') }, { separator: true }, { label: 'Doubts', icon: CircleHelp, onPress: () => router.push('/doubts') }, { label: 'Regrade requests', icon: Scale, onPress: () => router.push('/regrades') }]}>
      <HomeLayout main={main} rail={rail} />
      <JoinCourseSheet visible={join} onClose={() => setJoin(false)} />
    </ScreenScaffold>
  );
}

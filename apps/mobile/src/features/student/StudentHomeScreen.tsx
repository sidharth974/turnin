import { useRouter } from 'expo-router';
import { CalendarRange, CircleHelp, Plus, Scale } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { Section, ScreenScaffold, useBreakpoint } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { Button } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { StudentAssignmentRow } from '@/features/coursework/AssignmentRowItem';
import { PageTitle } from '@/features/coursework/PageTitle';
import { JoinCourseSheet } from '@/features/student/JoinCourseSheet';
import { OPEN_STATUSES } from '@/lib/agenda';
import { useMyStats } from '@/lib/api/agenda';
import { useAllAssignments } from '@/lib/api/assignments';
import { useCourseList } from '@/lib/api/posts';
import { dueLabel, plural } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';

/** "Today": one focus (the next thing due) and one calm list. Stats live on Courses, the course list on its own tab. */
export function StudentHomeScreen() {
  const router = useRouter();
  const { me } = useProfile();
  const { isWide } = useBreakpoint();
  const assignments = useAllAssignments();
  const stats = useMyStats();
  const courses = useCourseList();
  const [join, setJoin] = useState(false);
  const [now] = useState(() => Date.now());
  const colorOf = useMemo(() => new Map((courses.data ?? []).map((c) => [c.id, c.color ?? c.id])), [courses.data]);
  const due = useMemo(
    () =>
      (assignments.data ?? [])
        .filter((a) => a.status === 'published' && a.due_at && a.my_status && OPEN_STATUSES.has(a.my_status))
        .sort((x, y) => new Date(x.due_at!).getTime() - new Date(y.due_at!).getTime()),
    [assignments.data],
  );
  const next = due[0];
  const rest = due.slice(1, 8);
  const first = (me?.full_name ?? '').split(' ')[0];
  const noCourses = !courses.isLoading && (courses.data ?? []).length === 0;
  const dueWeek = stats.data?.due_this_week ?? 0;
  const title = first ? `Hi, ${first}` : 'Today';
  const subtitle = dueWeek > 0 ? `${plural(dueWeek, 'thing')} due this week` : undefined;
  const refresh = () => {
    void assignments.refetch();
    void stats.refetch();
    void courses.refetch();
  };

  return (
    <ScreenScaffold title={isWide ? undefined : title} subtitle={isWide ? undefined : subtitle} width="reading" gap={56} onRefresh={refresh} refreshing={assignments.isRefetching} menu={[{ label: 'Join a course', icon: Plus, onPress: () => setJoin(true) }, { label: 'Weekly recap', icon: CalendarRange, onPress: () => router.push('/weekly-recap') }, { separator: true }, { label: 'Doubts', icon: CircleHelp, onPress: () => router.push('/doubts') }, { label: 'Regrade requests', icon: Scale, onPress: () => router.push('/regrades') }]}>
      {isWide ? <PageTitle title={title} subtitle={subtitle} /> : null}
      {assignments.isLoading ? (
        <SkeletonRows />
      ) : assignments.isError ? (
        <ErrorState error={assignments.error} onRetry={() => void assignments.refetch()} />
      ) : !next ? (
        <EmptyState
          title={noCourses ? 'No courses yet' : 'Nothing due'}
          message={noCourses ? 'Your professor adds you by email or phone. Sign in with the one they have on the roster and your courses appear here on their own.' : 'You are all caught up. Enjoy it.'}
          action={noCourses ? <Button label="Have a join code?" variant="secondary" icon={Plus} onPress={() => setJoin(true)} /> : undefined}
        />
      ) : (
        <>
          <FadeRise index={1}>
            <View style={{ gap: 12 }}>
              <Text size={13} weight="medium" color="muted">
                Next up
              </Text>
              <Text size={isWide ? 32 : 28} lineHeight={isWide ? 38 : 34} weight="light" accessibilityRole="header">
                {next.title}
              </Text>
              <Text size={14} color={new Date(next.due_at!).getTime() < now ? 'danger' : 'muted'}>
                {next.course_code} · {dueLabel(next.due_at!)}
              </Text>
              <View style={{ paddingTop: 8 }}>
                <Button label="Open" onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: next.id } })} />
              </View>
            </View>
          </FadeRise>
          {rest.length > 0 ? (
            <FadeRise index={2}>
              <Section title="Coming up">
                {rest.map((a) => (
                  <StudentAssignmentRow key={a.id} a={a} color={colorOf.get(a.course_id)} />
                ))}
              </Section>
            </FadeRise>
          ) : null}
        </>
      )}
      <JoinCourseSheet visible={join} onClose={() => setJoin(false)} />
    </ScreenScaffold>
  );
}

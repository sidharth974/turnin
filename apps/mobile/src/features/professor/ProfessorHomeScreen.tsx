import { useRouter, type Href } from 'expo-router';
import { ClipboardCheck, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { Row, ScreenScaffold, Section, useBreakpoint } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { firstName } from '@/features/professor/greeting';
import { Text } from '@/components/ui/text';
import { CourseFormSheet } from '@/features/professor/CourseFormSheet';
import { KIND_ICON } from '@/features/coursework/AssignmentRowItem';
import { useAllAssignments } from '@/lib/api/assignments';
import { useCourseList } from '@/lib/api/posts';
import { useNeedsReview, useProfessorQueues } from '@/lib/api/stats';
import { dateTimeLabel, plural } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';

function Counter({ value, label, onPress }: { value: number; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${value} ${label}`} onPress={onPress} style={{ flex: 1, minWidth: 100, gap: 2, paddingVertical: 2 }}>
      <Text size={28} weight="bold">
        {value}
      </Text>
      <Text variant="meta" color="muted">
        {label}
      </Text>
    </Pressable>
  );
}

/** Professor home: what needs attention now. */
export function ProfessorHomeScreen() {
  const router = useRouter();
  const { me } = useProfile();
  const { isWide } = useBreakpoint();
  const review = useNeedsReview();
  const all = useAllAssignments();
  const queues = useProfessorQueues();
  const courses = useCourseList();
  const [form, setForm] = useState(false);
  const [now] = useState(() => Date.now());
  const upcoming = useMemo(() => (all.data ?? []).filter((a) => a.status === 'published' && a.due_at && new Date(a.due_at).getTime() > now).sort((a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime()).slice(0, 5), [all.data, now]);
  const refresh = () => {
    void review.refetch();
    void queues.refetch();
    void courses.refetch();
  };
  const first = firstName(me?.full_name);
  const colorOf = useMemo(() => new Map((courses.data ?? []).map((c) => [c.id, c.color ?? c.id])), [courses.data]);
  const noCourses = !courses.isLoading && (courses.data ?? []).length === 0;

  if (noCourses) {
    return (
      <ScreenScaffold title={first ? `Hello, ${first}` : 'Home'} tabRoot>
        <EmptyState icon={Plus} title="Start with a course" message="Create a course, add your students by roster (roll number plus email or phone), then publish your first assignment." action={<Button label="Create a course" icon={Plus} onPress={() => setForm(true)} />} />
        <CourseFormSheet visible={form} onClose={() => setForm(false)} onSaved={(id) => router.push({ pathname: '/course/[id]', params: { id } })} />
      </ScreenScaffold>
    );
  }
  const reg = queues.data?.regrades ?? [];
  const dbt = queues.data?.doubts ?? [];
  return (
    <ScreenScaffold title={first ? `Hello, ${first}` : 'Home'} tabRoot width="wide" onRefresh={refresh} refreshing={review.isRefetching}>
      <Card variant="feature" style={{ flexDirection: 'row', gap: 16 }}>
        <Counter value={review.totalWaiting} label="to grade" onPress={() => router.push('/prof/reviews')} />
        <Counter value={reg.length} label="regrade requests" onPress={() => router.push('/prof/reviews')} />
        <Counter value={dbt.length} label="unanswered doubts" onPress={() => router.push('/doubts')} />
      </Card>
      <View style={{ flexDirection: isWide ? 'row' : 'column', gap: isWide ? 40 : 24, alignItems: 'flex-start' }}>
        <View style={{ flex: isWide ? 1 : undefined, width: '100%', gap: 24 }}>
          <FadeRise>
            <Section title="Needs review" count={review.rows.length || undefined}>
              {all.isLoading ? <SkeletonRows count={3} /> : all.isError ? <ErrorState error={all.error} onRetry={() => void all.refetch()} /> : review.rows.length === 0 ? (
                <Text variant="meta" color="muted">
                  Nothing waiting. New submissions show up here.
                </Text>
              ) : (
                review.rows.slice(0, 6).map(({ a, waiting }) => <Row key={a.id} icon={ClipboardCheck} color={colorOf.get(a.course_id) ?? a.course_id} title={a.title} secondary={`${a.course_code} · ${a.submitted_count}/${a.student_count} submitted`} trailing={<Badge label={`${waiting} to grade`} tone="accent" />} onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })} />)
              )}
            </Section>
          </FadeRise>
          <FadeRise index={1}>
            <Section title="Upcoming deadlines">
              {upcoming.length === 0 ? (
                <Text variant="meta" color="muted">
                  No published deadlines ahead.
                </Text>
              ) : (
                upcoming.map((a) => <Row key={a.id} icon={KIND_ICON[a.kind]} color={colorOf.get(a.course_id) ?? a.course_id} title={a.title} secondary={`${a.course_code} · ${dateTimeLabel(a.due_at)} · ${a.submitted_count ?? 0}/${a.student_count ?? 0} in`} onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })} />)
              )}
            </Section>
          </FadeRise>
        </View>
        <View style={{ flex: isWide ? 1 : undefined, width: '100%', gap: 24 }}>
          <FadeRise index={2}>
            <Section title="Regrade requests">
              {reg.length === 0 ? (
                <Text variant="meta" color="muted">
                  No open requests.
                </Text>
              ) : (
                reg.slice(0, 5).map((r) => <Row key={r.id} title={r.assignment_title} secondary={`${r.student_name ?? 'A student'}: ${r.reason}`} onPress={() => router.push(`/regrade/${r.submission_id}` as Href)} />)
              )}
            </Section>
          </FadeRise>
          <FadeRise index={3}>
            <Section title="Your courses" action={{ label: 'New', onPress: () => setForm(true) }}>
              {(courses.data ?? []).slice(0, 6).map((c) => (
                <Row key={c.id} color={c.color ?? c.id} title={c.title} secondary={`${c.code} · ${plural(c.student_count, 'student')}`} onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })} />
              ))}
            </Section>
          </FadeRise>
        </View>
      </View>
      <CourseFormSheet visible={form} onClose={() => setForm(false)} onSaved={(id) => router.push({ pathname: '/course/[id]', params: { id } })} />
    </ScreenScaffold>
  );
}

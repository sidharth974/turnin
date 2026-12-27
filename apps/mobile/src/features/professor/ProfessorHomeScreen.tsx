import { useRouter, type Href } from 'expo-router';
import { ClipboardCheck, HeartPulse, MessageCircleQuestion, Plus, RotateCcw } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { Row, ScreenScaffold, Section, useBreakpoint } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { CourseFormSheet } from '@/features/professor/CourseFormSheet';
import { useAllAssignments } from '@/lib/api/assignments';
import { useCourseList } from '@/lib/api/posts';
import { useNeedsReview, useProfessorQueues } from '@/lib/api/stats';
import { dateTimeLabel, plural } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';

function Counter({ value, label, icon: Icon, onPress }: { value: number; label: string; icon: typeof ClipboardCheck; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={`${value} ${label}`} style={{ flex: 1, minWidth: 140, gap: 6 }}>
      <Icon size={18} color={colors.muted} strokeWidth={1.8} />
      <Text size={28} weight="bold">
        {value}
      </Text>
      <Text variant="meta" color="muted">
        {label}
      </Text>
    </Card>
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
  const first = (me?.full_name ?? '').split(' ')[0];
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
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Counter value={review.totalWaiting} label="submissions to grade" icon={ClipboardCheck} onPress={() => router.push('/prof/reviews')} />
        <Counter value={reg.length} label="open regrade requests" icon={RotateCcw} onPress={() => router.push('/prof/reviews')} />
        <Counter value={dbt.length} label="unanswered doubts" icon={MessageCircleQuestion} onPress={() => (courses.data?.[0] ? router.push({ pathname: '/course/[id]', params: { id: courses.data[0].id } }) : undefined)} />
      </View>
      <View style={{ flexDirection: isWide ? 'row' : 'column', gap: 16, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, width: '100%', gap: 16 }}>
          <FadeRise>
            <Section title="Needs review">
              {all.isLoading ? <SkeletonRows count={3} /> : all.isError ? <ErrorState error={all.error} onRetry={() => void all.refetch()} /> : review.rows.length === 0 ? (
                <View style={{ padding: 16 }}>
                  <Text variant="meta" color="muted">
                    Nothing waiting. New submissions show up here.
                  </Text>
                </View>
              ) : (
                review.rows.slice(0, 6).map(({ a, waiting }) => <Row key={a.id} title={a.title} secondary={`${a.course_code} · ${a.submitted_count}/${a.student_count} submitted`} trailing={<Badge label={`${waiting} to grade`} tone="accent" />} onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })} />)
              )}
            </Section>
          </FadeRise>
          <FadeRise index={1}>
            <Section title="Upcoming deadlines">
              {upcoming.length === 0 ? (
                <View style={{ padding: 16 }}>
                  <Text variant="meta" color="muted">
                    No published deadlines ahead.
                  </Text>
                </View>
              ) : (
                upcoming.map((a) => <Row key={a.id} title={a.title} secondary={`${a.course_code} · ${dateTimeLabel(a.due_at)} · ${a.submitted_count ?? 0}/${a.student_count ?? 0} in`} onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })} />)
              )}
            </Section>
          </FadeRise>
        </View>
        <View style={{ flex: 1, width: '100%', gap: 16 }}>
          <FadeRise index={2}>
            <Section title="Regrade requests">
              {reg.length === 0 ? (
                <View style={{ padding: 16 }}>
                  <Text variant="meta" color="muted">
                    No open requests.
                  </Text>
                </View>
              ) : (
                reg.slice(0, 5).map((r) => <Row key={r.id} title={r.assignment_title} secondary={`${r.student_name ?? 'A student'}: ${r.reason}`} onPress={() => router.push(`/regrade/${r.submission_id}` as Href)} />)
              )}
            </Section>
          </FadeRise>
          <FadeRise index={3}>
            <Section title="Your courses" action={{ label: 'New', onPress: () => setForm(true) }}>
              {(courses.data ?? []).slice(0, 6).map((c) => (
                <Row key={c.id} icon={HeartPulse} title={`${c.code} · ${c.title}`} secondary={`${plural(c.student_count, 'student')}. See class health`} onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })} />
              ))}
            </Section>
          </FadeRise>
        </View>
      </View>
      <CourseFormSheet visible={form} onClose={() => setForm(false)} onSaved={(id) => router.push({ pathname: '/course/[id]', params: { id } })} />
    </ScreenScaffold>
  );
}

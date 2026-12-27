import { useRouter, type Href } from 'expo-router';
import { CircleHelp, Plus, Scale } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { Row, ScreenScaffold, Section, useBreakpoint } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { Button } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { PageTitle } from '@/features/coursework/PageTitle';
import { firstName } from '@/features/professor/greeting';
import { CourseFormSheet } from '@/features/professor/CourseFormSheet';
import { useAllAssignments } from '@/lib/api/assignments';
import { useCourseList } from '@/lib/api/posts';
import { useNeedsReview, useProfessorQueues } from '@/lib/api/stats';
import { dateTimeLabel, plural } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';

/** Professor home: one focus (what needs your attention) and one calm list. Deadlines and courses live on their own tabs. */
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
  const colorOf = useMemo(() => new Map((courses.data ?? []).map((c) => [c.id, c.color ?? c.id])), [courses.data]);
  const next = useMemo(() => (all.data ?? []).filter((a) => a.status === 'published' && a.due_at && new Date(a.due_at).getTime() > now).sort((a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime())[0], [all.data, now]);
  const first = firstName(me?.full_name);
  const title = first ? `Hello, ${first}` : 'Home';
  const noCourses = !courses.isLoading && (courses.data ?? []).length === 0;
  const reg = queues.data?.regrades ?? [];
  const dbt = queues.data?.doubts ?? [];
  const refresh = () => {
    void review.refetch();
    void queues.refetch();
    void courses.refetch();
  };
  const head = isWide ? <PageTitle title={title} /> : null;
  const sheet = <CourseFormSheet visible={form} onClose={() => setForm(false)} onSaved={(id) => router.push({ pathname: '/course/[id]', params: { id } })} />;

  if (noCourses) {
    return (
      <ScreenScaffold title={isWide ? undefined : title} width="reading" gap={56}>
        {head}
        <EmptyState icon={Plus} title="Start with a course" message="Create a course, add your students by roster (roll number plus email or phone), then publish your first assignment." action={<Button label="Create a course" icon={Plus} onPress={() => setForm(true)} />} />
        {sheet}
      </ScreenScaffold>
    );
  }
  const extra = [reg.length ? plural(reg.length, 'regrade request') : null, dbt.length ? plural(dbt.length, 'unanswered doubt') : null].filter(Boolean).join('  ·  ');
  return (
    <ScreenScaffold title={isWide ? undefined : title} width="reading" gap={56} onRefresh={refresh} refreshing={review.isRefetching} menu={[{ label: 'New course', icon: Plus, onPress: () => setForm(true) }, { separator: true }, { label: 'Doubt inbox', icon: CircleHelp, onPress: () => router.push('/doubts') }, { label: 'Regrade requests', icon: Scale, onPress: () => router.push('/regrades') }]}>
      {head}
      <FadeRise index={1}>
        <View style={{ gap: 8 }}>
          <Text size={13} weight="medium" color="muted">
            Needs your attention
          </Text>
          <Text size={isWide ? 48 : 40} lineHeight={isWide ? 54 : 46} weight="light">
            {review.totalWaiting}
          </Text>
          <Text size={14} color="muted">
            {review.totalWaiting === 1 ? 'submission to grade' : 'submissions to grade'}
            {extra ? `  ·  ${extra}` : ''}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, paddingTop: 12, flexWrap: 'wrap' }}>
            <Button label="Open reviews" onPress={() => router.push('/prof/reviews')} />
            {reg.length > 0 ? <Button label="Regrades" variant="ghost" onPress={() => router.push(`/regrade/${reg[0].submission_id}` as Href)} /> : null}
            {dbt.length > 0 ? <Button label="Doubts" variant="ghost" onPress={() => router.push('/doubts')} /> : null}
          </View>
        </View>
      </FadeRise>
      <FadeRise index={2}>
        <Section title="Needs review">
          {all.isLoading ? (
            <SkeletonRows count={3} />
          ) : all.isError ? (
            <ErrorState error={all.error} onRetry={() => void all.refetch()} />
          ) : review.rows.length === 0 ? (
            <Text variant="meta" color="muted">
              Nothing waiting. New submissions show up here.
            </Text>
          ) : (
            review.rows.slice(0, 6).map(({ a, waiting }) => <Row key={a.id} color={colorOf.get(a.course_id) ?? a.course_id} title={a.title} secondary={`${a.course_code} · ${a.submitted_count}/${a.student_count} submitted`} value={`${waiting} to grade`} onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })} />)
          )}
        </Section>
      </FadeRise>
      {next ? (
        <FadeRise index={3}>
          <Text size={13} color="muted">
            Next deadline: {next.title} · {next.course_code} · {dateTimeLabel(next.due_at)}
          </Text>
        </FadeRise>
      ) : null}
      {sheet}
    </ScreenScaffold>
  );
}

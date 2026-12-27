import { useRouter, type Href } from 'expo-router';
import { ClipboardCheck } from 'lucide-react-native';
import { View } from 'react-native';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { Row, ScreenScaffold, Section } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { useCourseList } from '@/lib/api/posts';
import { useNeedsReview, useProfessorQueues } from '@/lib/api/stats';
import { dateTimeLabel, plural } from '@/lib/format';

/** Reviews: assignments with ungraded work and open regrade requests. */
export function ProfessorReviewsScreen() {
  const router = useRouter();
  const review = useNeedsReview();
  const queues = useProfessorQueues();
  const courses = useCourseList();
  const colorOf = new Map((courses.data ?? []).map((c) => [c.id, c.color ?? c.id]));
  const regrades = queues.data?.regrades ?? [];
  return (
    <ScreenScaffold title="Reviews" tabRoot width="reading" gap={56} onRefresh={() => { void review.refetch(); void queues.refetch(); }} refreshing={review.isRefetching}>
      {review.isLoading ? (
        <SkeletonRows />
      ) : review.isError ? (
        <ErrorState error={review.error} onRetry={() => void review.refetch()} />
      ) : review.rows.length === 0 && regrades.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="All caught up" message="Submissions to grade and regrade requests will show up here." />
      ) : (
        <View style={{ gap: 56 }}>
          <FadeRise>
          <Section title="To grade" count={review.totalWaiting}>
            {review.rows.length === 0 ? <Row title="Nothing waiting" /> : review.rows.map(({ a, waiting }) => <Row key={a.id} color={colorOf.get(a.course_id) ?? a.course_id} title={a.title} secondary={`${a.course_code} · ${a.due_at ? dateTimeLabel(a.due_at) : 'no deadline'}`} value={`${waiting} to grade`} onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })} />)}
          </Section>
          </FadeRise>
          <FadeRise index={1}>
          <Section title="Regrade requests" count={regrades.length} footer={queues.isError ? 'Could not load regrade requests. Pull to refresh.' : undefined}>
            {regrades.length === 0 ? <Row title="No open requests" /> : regrades.map((r) => <Row key={r.id} title={r.assignment_title} secondary={`${r.student_name ?? 'A student'} · ${plural(1, 'request')}: ${r.reason}`} onPress={() => router.push(`/regrade/${r.submission_id}` as Href)} />)}
          </Section>
          </FadeRise>
        </View>
      )}
    </ScreenScaffold>
  );
}

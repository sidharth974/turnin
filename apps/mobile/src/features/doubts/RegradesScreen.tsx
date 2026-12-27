import { useRouter } from 'expo-router';
import { Scale } from 'lucide-react-native';
import { useMemo, useState } from 'react';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { Segmented } from '@/components/ui/forms';
import { Row, ScreenScaffold, Section } from '@/components/ui/layout';
import { Text } from '@/components/ui/text';
import { RegradeStatusBadge } from '@/features/doubts/RegradeParts';
import { useRegrades, type RegradeRow } from '@/lib/api/regrades';
import { dateTimeLabel } from '@/lib/format';
import { regradeOutcome, windowState } from '@/lib/regrades';
import { useNow } from '@/lib/use-now';
import { useProfile } from '@/providers/profile-provider';

/**
 * `/regrades`: professors get the queue of open requests (closing windows first) plus decided history; students get the
 * history of their own requests. Rows open `/regrade/[submissionId]`.
 */
export function RegradesScreen() {
  const router = useRouter();
  const { me } = useProfile();
  const staff = !!me && me.role !== 'student';
  const q = useRegrades();
  const now = useNow(60_000);
  const [tab, setTab] = useState<'open' | 'done'>('open');

  const { open, done } = useMemo(() => {
    const rows = q.data ?? [];
    const o = rows.filter((r) => r.status === 'open').sort((a, b) => (a.window_ends_at ?? '9').localeCompare(b.window_ends_at ?? '9'));
    return { open: o, done: rows.filter((r) => r.status !== 'open') };
  }, [q.data]);
  const list = tab === 'open' ? open : done;

  const go = (r: RegradeRow) => router.push({ pathname: '/regrade/[submissionId]', params: { submissionId: r.submission_id } });
  const secondary = (r: RegradeRow) => {
    const w = r.status === 'open' ? windowState(r.window_ends_at, now).label : '';
    return [staff ? r.student_name : null, r.status === 'open' ? w || dateTimeLabel(r.created_at) : regradeOutcome(r)].filter(Boolean).join(' · ');
  };

  let body;
  if (q.isLoading) body = <SkeletonRows count={4} />;
  else if (q.isError && !q.data) body = <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  else if (list.length === 0) {
    body = (
      <EmptyState
        icon={Scale}
        title={tab === 'open' ? (staff ? 'No requests waiting' : 'No open requests') : 'No past requests'}
        message={staff ? (tab === 'open' ? 'When a student asks for a regrade it shows up here, with the window left to decide.' : 'Decisions you make are kept here.') : 'Open a graded assignment and choose "Ask for a regrade" if you think a mark is wrong. Each course has a time window.'}
      />
    );
  } else {
    body = (
      <Section>
        {list.map((r) => (
          <Row key={r.id} title={r.assignment_title} secondary={secondary(r)} trailing={<RegradeStatusBadge status={r.status} />} onPress={() => go(r)} />
        ))}
      </Section>
    );
  }

  return (
    <ScreenScaffold title="Regrade requests" subtitle={staff ? 'Redressal queue' : 'Ask for a second look at a grade'} back width="reading" onRefresh={() => void q.refetch()} refreshing={q.isRefetching && !q.isLoading}>
      <Segmented
        value={tab}
        onChange={setTab}
        accessibilityLabel="Requests"
        options={[
          { value: 'open', label: `Open${open.length ? ` (${open.length})` : ''}` },
          { value: 'done', label: staff ? 'Decided' : 'History' },
        ]}
      />
      {body}
      <Text variant="caption" color="muted">
        {staff ? 'Every decision needs a written response. The student sees it with the new score.' : 'Your professor reviews the request with your original submission and the rubric.'}
      </Text>
    </ScreenScaffold>
  );
}

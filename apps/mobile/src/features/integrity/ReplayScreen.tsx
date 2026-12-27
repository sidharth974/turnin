/** `/replay/[submissionId]`: full-screen writing timeline for a submission (professor, or the student for their own). */
import { useLocalSearchParams } from 'expo-router';

import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { ScreenScaffold } from '@/components/ui/layout';
import { Note } from '@/components/ui/primitives';
import { useRevisions } from '@/lib/api/integrity';

import { SIGNALS_DISCLAIMER } from './copy';
import { ReplayPlayer } from './ReplayPlayer';

export function ReplayScreen() {
  const { submissionId } = useLocalSearchParams<{ submissionId: string }>();
  const q = useRevisions(submissionId);
  return (
    <ScreenScaffold title="Writing timeline" back width="wide" onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <Skeleton height={320} /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <ReplayPlayer revisions={q.data ?? []} height={520} />}
      <Note>{SIGNALS_DISCLAIMER}</Note>
    </ScreenScaffold>
  );
}

export default ReplayScreen;

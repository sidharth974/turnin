import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Copy, ExternalLink, RotateCcw } from 'lucide-react-native';
import { View } from 'react-native';

import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Row, ScreenScaffold, Section } from '@/components/ui/layout';
import { Button, IconButton } from '@/components/ui/primitives';
import { StatusPill } from '@/components/ui/status-pill';
import { Text } from '@/components/ui/text';
import { GradeSummary } from '@/features/coursework/GradeSummary';
import { SubmissionView } from '@/features/coursework/SubmissionView';
import { useAssignment, useQuizQuestions } from '@/lib/api/assignments';
import { useMySubmissionById, useSubmissionVersions } from '@/lib/api/submissions';
import { dateTimeLabel, formatScore } from '@/lib/format';
import { copyOrShare } from '@/lib/share';
import { shortHash } from '@/lib/submission-rules';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** `/submission/:id` for students: what I turned in, the grade once published, receipts for every version. */
export function MySubmissionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const sq = useMySubmissionById(id);
  const s = sq.data ?? null;
  const aq = useAssignment(s?.assignment_id);
  const quiz = useQuizQuestions(aq.data?.kind === 'quiz' ? aq.data.id : undefined);
  const versions = useSubmissionVersions(s?.id);

  if (sq.isLoading) {
    return (
      <ScreenScaffold title="Submission" back>
        <Skeleton height={80} />
        <Skeleton height={200} />
      </ScreenScaffold>
    );
  }
  if (sq.isError || !s) {
    return (
      <ScreenScaffold title="Submission" back>
        {sq.isError ? <ErrorState error={sq.error} onRetry={() => void sq.refetch()} /> : <EmptyState title="Submission not found" message="It may belong to someone else or no longer exist." />}
      </ScreenScaffold>
    );
  }
  const a = aq.data;
  const published = !!s.grade_published_at && s.score != null;
  return (
    <ScreenScaffold title={a?.title ?? 'Submission'} subtitle={a ? `${a.course_code} · version ${s.version}` : undefined} back width="reading" onRefresh={() => void sq.refetch()} refreshing={sq.isRefetching}>
      <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <StatusPill status={s.my_status} label={published && a ? `Graded ${formatScore(s.score, a.points)}` : undefined} />
          {s.submitted_at ? (
            <Text variant="meta" color="muted">
              Submitted {dateTimeLabel(s.submitted_at)}
            </Text>
          ) : (
            <Text variant="meta" color="muted">
              Not submitted
            </Text>
          )}
        </View>
        {a ? <Button label="Open assignment" variant="secondary" compact icon={ExternalLink} onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })} /> : null}
      </View>
      {published && a ? <GradeSummary score={s.score!} points={a.points} rubric={a.rubric} rubricScores={s.rubric_scores} feedback={s.feedback} penaltyPct={s.penalty_pct} /> : null}
      {published ? <Button label="Request a regrade" icon={RotateCcw} variant="secondary" onPress={() => router.push(`/regrade/${s.id}` as Href)} /> : null}
      {a ? <SubmissionView kind={a.kind} content={s} questions={quiz.data} /> : null}
      <Section title="Receipts">
        {(versions.data ?? []).length === 0 && s.receipt_hash ? <Row title={`Version ${s.version}`} secondary={shortHash(s.receipt_hash)} /> : null}
        {(versions.data ?? []).map((v) => (
          <Row key={v.version} title={`Version ${v.version}`} secondary={`${dateTimeLabel(v.submitted_at)} · ${shortHash(v.receipt_hash)}`} trailing={<IconButton icon={Copy} label={`Copy receipt of version ${v.version}`} onPress={() => void copyOrShare(v.receipt_hash).then((r) => r === 'copied' && toast.success('Receipt copied'))} />} />
        ))}
      </Section>
    </ScreenScaffold>
  );
}

import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { CircleHelp, Clock, Copy, Gavel, RotateCcw, Send } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';

import { CountdownLabel } from '@/components/ui/countdown-label';
import { confirm } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { ListGroup, Row, ScreenScaffold, Section, useBreakpoint } from '@/components/ui/layout';
import { Markdownish } from '@/components/ui/markdownish';
import { Button, Card, IconButton } from '@/components/ui/primitives';
import { StatusPill } from '@/components/ui/status-pill';
import { Text } from '@/components/ui/text';
import { useBump } from '@/components/ui/motion';
import { AskDoubtSheet } from '@/features/coursework/AskDoubtSheet';
import { AttachmentList } from '@/features/coursework/AttachmentList';
import { GradeSummary } from '@/features/coursework/GradeSummary';
import { CodeLabPanel } from '@/features/codelab/CodeLabPanel';
import { QuizPanel } from '@/features/student/QuizPanel';
import { SubmitSheet } from '@/features/student/SubmitSheet';
import { useAnswerDraft } from '@/features/student/useAnswerDraft';
import { WrittenPanel } from '@/features/student/WrittenPanel';
import { useAssignment, useQuizQuestions } from '@/lib/api/assignments';
import { useMyCases, useMySubmission, useSubmissionVersions, useSubmitAssignment, useUnsubmit, type SubmitResult } from '@/lib/api/submissions';
import { useAttachmentUploader, type UploadItem } from '@/lib/api/uploads';
import { errorMessage } from '@/lib/errors';
import { dateTimeLabel, formatScore } from '@/lib/format';
import { latePolicyText } from '@/lib/grading';
import { answeredCount, type QuizAnswer } from '@/lib/quiz';
import { copyOrShare } from '@/lib/share';
import { canUnsubmit, editState, shortHash } from '@/lib/submission-rules';
import { KIND_LABEL } from '@/lib/composer';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';

/** Student assignment page: instructions, deadline, the submission experience for the kind, grade, history. */
export function StudentAssignmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const { isWide } = useBreakpoint();
  const aq = useAssignment(id);
  const sq = useMySubmission(id);
  const a = aq.data ?? null;
  const sub = sq.data ?? null;
  const quizQ = useQuizQuestions(a?.kind === 'quiz' ? a.id : undefined);
  const cases = useMyCases(id);
  const versions = useSubmissionVersions(sub?.id);
  const submit = useSubmitAssignment();
  const unsubmit = useUnsubmit();
  const [sheet, setSheet] = useState(false);
  const [ask, setAsk] = useState(false);
  const [receipt, setReceipt] = useState<SubmitResult | null>(null);
  const bump = useBump(receipt?.receipt_hash);

  const state = a ? editState(a, sub) : 'not_open';
  const editable = state === 'editable';
  const kind = a?.kind ?? 'written';
  const usesText = kind === 'written' || kind === 'file';

  const s = a?.settings ?? {};
  const uploader = useAttachmentUploader({ scope: 'submission', ref: id, limits: { allowedExt: s.allowed_ext, maxFiles: s.max_files ?? (kind === 'file' ? 5 : 3), maxBytes: (s.max_mb ?? 25) * 1_048_576 } });
  const uploaderRef = useRef(uploader);
  useEffect(() => {
    uploaderRef.current = uploader;
  });
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !sq.isFetched) return;
    seeded.current = true;
    const initial: UploadItem[] = (sub?.attachments ?? []).map((x) => ({ key: x.id, name: x.name, size: x.size, mime: x.mime, status: 'ready', progress: 1, attachmentId: x.id }));
    if (initial.length) uploader.reset(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sq.isFetched, sub]);
  const getIds = useCallback(() => (usesText ? uploaderRef.current.ids : null), [usesText]);

  const draft = useAnswerDraft({ assignmentId: id, kind, serverRow: sub, serverReady: sq.isFetched && aq.isFetched, enabled: editable && kind !== 'code', getAttachmentIds: getIds });
  const idsKey = uploader.ids.join(',');
  const firstIds = useRef(true);
  useEffect(() => {
    if (firstIds.current) {
      firstIds.current = false;
      return;
    }
    if (editable && usesText && !uploader.busy) draft.touch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, uploader.busy]);

  if (aq.isLoading || sq.isLoading) {
    return (
      <ScreenScaffold title="Assignment" back>
        <Skeleton height={28} width="70%" />
        <Skeleton height={90} />
        <Skeleton height={220} />
      </ScreenScaffold>
    );
  }
  if (aq.isError || !a) {
    return (
      <ScreenScaffold title="Assignment" back>
        {aq.isError ? <ErrorState error={aq.error} onRetry={() => void aq.refetch()} /> : <EmptyState title="Assignment not found" message="It may have been removed, or you are not in this course." />}
      </ScreenScaffold>
    );
  }

  const openCase = (cases.data ?? []).find((c) => c.status !== 'resolved');
  const published = !!sub?.grade_published_at && sub.score != null;
  const questions = quizQ.data;
  const answered = questions ? answeredCount(questions, draft.quiz as Record<string, QuizAnswer>) : 0;

  const lines: string[] = [];
  if (usesText && draft.text.trim()) lines.push(`Typed answer (${draft.text.trim().split(/\s+/).length} words)`);
  if (usesText) lines.push(`${uploader.ids.length} file${uploader.ids.length === 1 ? '' : 's'} attached`);
  if (kind === 'quiz' && questions) lines.push(`${answered} of ${questions.length} questions answered`);
  const warnings: string[] = [];
  if (kind === 'quiz' && questions && answered < questions.length) warnings.push(`${questions.length - answered} question${questions.length - answered === 1 ? ' is' : 's are'} unanswered and will score zero.`);
  if (kind === 'file' && uploader.ids.length === 0) warnings.push('No files attached yet.');
  if (kind === 'written' && !draft.text.trim() && uploader.ids.length === 0) warnings.push('Your answer is empty.');

  const doSubmit = async () => {
    try {
      const saved = await draft.flush();
      if (!saved) {
        toast.error('Your latest changes could not be saved. Check your connection and try again.');
        return;
      }
      const r = await submit.mutateAsync(a.id);
      setReceipt(r);
      setSheet(false);
      toast.success(r.is_late ? 'Submitted (late)' : 'Submitted');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const doUnsubmit = async () => {
    if (!(await confirm('Unsubmit?', 'Your work goes back to draft so you can edit it. You must submit again before the deadline.', { confirmLabel: 'Unsubmit', destructive: true }))) return;
    try {
      await unsubmit.mutateAsync(a.id);
      setReceipt(null);
      toast.success('Back to draft');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const showFooterSubmit = editable && kind !== 'code';
  const footer = showFooterSubmit ? (
    <Button label={sub?.status === 'returned' ? 'Resubmit' : 'Review and submit'} icon={Send} full disabled={uploader.busy || (kind === 'quiz' && (!questions || questions.length === 0))} onPress={() => setSheet(true)} />
  ) : state === 'submitted' && canUnsubmit(a, sub) ? (
    <Button label="Unsubmit to edit" icon={RotateCcw} variant="secondary" full loading={unsubmit.isPending} onPress={doUnsubmit} />
  ) : undefined;

  const showCountdown = state === 'editable';
  const metaLine = [`${a.points} points`, a.allow_resubmit ? 'Resubmission allowed' : null].filter(Boolean).join(' · ');

  const left = (
    <View style={{ gap: 24 }}>
      {openCase ? (
        <ListGroup>
          <Row icon={Gavel} danger title="Academic integrity case open" secondary="Read the concern and respond with your side" onPress={() => router.push(`/case/${openCase.id}` as Href)} />
        </ListGroup>
      ) : null}

      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <StatusPill status={sub?.my_status ?? a.my_status ?? 'missing'} label={undefined} />
          <Text variant="meta" color="muted">
            {metaLine}
          </Text>
        </View>
        {a.due_at ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Clock size={16} color={colors.muted} strokeWidth={1.9} />
            <Text size={15} weight="semibold">
              {showCountdown ? '' : 'Due '}
              {dateTimeLabel(a.due_at)}
            </Text>
            {showCountdown ? <CountdownLabel iso={a.due_at} /> : null}
          </View>
        ) : (
          <Text size={15} weight="semibold">
            No deadline
          </Text>
        )}
        <Text variant="meta" color="muted">
          {latePolicyText(a.late_policy, dateTimeLabel)}
        </Text>
        {state === 'closed' ? (
          <Text variant="meta" color="danger">
            This assignment is closed for changes.
          </Text>
        ) : null}
        {state === 'excused' ? (
          <Text variant="meta" color="muted">
            You are excused from this assignment.
          </Text>
        ) : null}
        {sub?.status === 'returned' && sub.returned_note ? (
          <View style={{ gap: 2 }}>
            <Text size={13} weight="semibold" color="status.returned">
              Sent back for rework
            </Text>
            <Text variant="meta" color="text2">
              {sub.returned_note}
            </Text>
          </View>
        ) : null}
      </View>

      {a.instructions?.trim() || (a.attachments && a.attachments.length > 0) ? (
        <Section title="Instructions" card={false}>
          <Markdownish text={a.instructions} />
          <AttachmentList items={a.attachments} />
        </Section>
      ) : null}
    </View>
  );

  const right = (
    <View style={{ gap: 24 }}>
      {state === 'not_open' ? (
        <EmptyState compact title="Not open yet" message="This assignment is not published." />
      ) : kind === 'code' ? (
        <Section title="Code lab" card={false}>
          <CodeLabPanel
            assignment={a as never}
            submission={(sub as never) ?? null}
            onSubmitted={() => {
              void sq.refetch();
              void aq.refetch();
              void qc.invalidateQueries({ queryKey: ['submissions'] });
              toast.success('Submitted');
            }}
          />
        </Section>
      ) : (
        <Section title={kind === 'quiz' ? 'Quiz' : 'Your work'} card={false}>
          {kind === 'quiz' ? (
            <QuizPanel questions={questions} loading={quizQ.isLoading} error={quizQ.isError} onRetry={() => void quizQ.refetch()} draft={draft} editable={editable} />
          ) : (
            <WrittenPanel assignment={a} draft={draft} uploader={uploader} editable={editable} submitted={sub?.attachments ?? []} />
          )}
        </Section>
      )}

      {receipt ? (
        <Animated.View style={{ transform: [{ scaleX: bump.scaleX }, { scaleY: bump.scaleY }] }}>
          <Card variant="feature" accessibilityRole="summary" style={{ gap: 6 }}>
            <Text size={15} weight="bold">
              Submitted. Here is your receipt.
            </Text>
            <Text variant="meta" color="text2">
              Version {receipt.version} · {dateTimeLabel(receipt.submitted_at)}
              {receipt.is_late ? ' · late' : ''}
            </Text>
            <Text size={12.5} color="text2" selectable>
              {receipt.receipt_hash}
            </Text>
            {receipt.auto_score != null ? (
              <Text size={14} weight="semibold">
                Auto score: {formatScore(receipt.auto_score, a.points)}
              </Text>
            ) : null}
          </Card>
        </Animated.View>
      ) : null}

      {published ? (
        <>
          <Section title="Your grade" card={false}>
            <GradeSummary score={sub!.score!} points={a.points} rubric={a.rubric} rubricScores={sub!.rubric_scores} feedback={sub!.feedback} penaltyPct={sub!.penalty_pct} />
          </Section>
          <Button label="Request a regrade" variant="secondary" icon={RotateCcw} onPress={() => router.push(`/regrade/${sub!.id}` as Href)} />
        </>
      ) : sub?.status === 'submitted' && kind === 'quiz' && sub.auto_score != null ? (
        <Text variant="meta" color="muted">
          Auto score so far: {formatScore(sub.auto_score, a.points)}. Your professor will publish the final grade.
        </Text>
      ) : null}

      {sub && sub.submitted_at ? (
        <Section title="Submission history">
          <Row title={`Version ${sub.version}${sub.is_late ? ' · late' : ''}`} secondary={`${dateTimeLabel(sub.submitted_at)} · receipt ${shortHash(sub.receipt_hash)}`} trailing={sub.receipt_hash ? <IconButton icon={Copy} label="Copy receipt hash" onPress={() => void copyOrShare(sub.receipt_hash!).then((r) => r === 'copied' && toast.success('Receipt copied'))} /> : undefined} />
          {(versions.data ?? [])
            .filter((v) => v.version !== sub.version)
            .map((v) => (
              <Row key={v.version} title={`Version ${v.version}`} secondary={`${dateTimeLabel(v.submitted_at)} · receipt ${shortHash(v.receipt_hash)}`} trailing={<IconButton icon={Copy} label={`Copy receipt of version ${v.version}`} onPress={() => void copyOrShare(v.receipt_hash).then((r) => r === 'copied' && toast.success('Receipt copied'))} />} />
            ))}
        </Section>
      ) : null}
    </View>
  );

  return (
    <ScreenScaffold
      title={a.title}
      subtitle={`${a.course_code} · ${KIND_LABEL[a.kind]}`}
      back
      onRefresh={() => {
        void aq.refetch();
        void sq.refetch();
      }}
      refreshing={aq.isRefetching || sq.isRefetching}
      width={kind === 'code' ? 'full' : 'wide'}
      footer={footer}
      right={<IconButton icon={CircleHelp} label="Ask a doubt about this assignment" onPress={() => setAsk(true)} />}>
      {isWide && kind !== 'code' ? (
        <View style={{ flexDirection: 'row', gap: 40, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>{left}</View>
          <View style={{ flex: 1.3, minWidth: 0 }}>{right}</View>
        </View>
      ) : (
        <>
          {left}
          {right}
        </>
      )}

      <SubmitSheet visible={sheet} onClose={() => setSheet(false)} onConfirm={doSubmit} busy={submit.isPending} title={a.title} lines={lines.length ? lines : ['Nothing added yet']} warnings={warnings} dueAt={a.due_at} policy={a.late_policy} resubmit={a.allow_resubmit} />
      <AskDoubtSheet visible={ask} onClose={() => setAsk(false)} courseId={a.course_id} assignmentId={a.id} assignmentTitle={a.title} />
    </ScreenScaffold>
  );
}

import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ban, Check, ExternalLink, Scale, Send, Undo2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '@/components/ui/feedback';
import { Segmented, TextArea, TextField } from '@/components/ui/forms';
import { ScreenScaffold, Section } from '@/components/ui/layout';
import { Button, Card, Note } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { GradeContextCard, RegradeEntry, WindowBadge } from '@/features/doubts/RegradeParts';
import { useDecideRegrade, useRegradeContext, useRegradeWindow, useRequestRegrade, useSubmissionRegrades, useWithdrawRegrade, type RegradeContext, type RegradeRow } from '@/lib/api/regrades';
import { errorMessage } from '@/lib/errors';
import { dateTimeLabel } from '@/lib/format';
import { REGRADE_REASON_MAX, REGRADE_REASON_MIN, validateDecision, validateRegradeReason, windowEnd, windowState } from '@/lib/regrades';
import { useNow } from '@/lib/use-now';
import { useSubmitShortcut } from '@/lib/use-submit-shortcut';
import { useProfile } from '@/providers/profile-provider';
import { useToast } from '@/providers/toast-provider';

function StudentForm({ ctx, requests, submissionId }: { ctx: RegradeContext; requests: RegradeRow[]; submissionId: string }) {
  const serverWindow = useRegradeWindow(submissionId);
  const toast = useToast();
  const now = useNow(30_000);
  const request = useRequestRegrade();
  const withdraw = useWithdrawRegrade();
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const open = requests.find((r) => r.status === 'open');
  const history = requests.filter((r) => r.id !== open?.id);
  const end = open?.window_ends_at ?? serverWindow.data?.window_ends_at ?? windowEnd(ctx.submission.grade_published_at, ctx.windowDays);
  const win = windowState(end, now);
  const blocked = serverWindow.data ? !serverWindow.data.can_request && !serverWindow.data.has_open_request : false;
  const published = ctx.submission.score != null && !!ctx.submission.grade_published_at;
  const error = validateRegradeReason(reason);

  const send = async () => {
    setTried(true);
    if (error) return;
    try {
      await request.mutateAsync({ submissionId, reason });
      setReason('');
      setTried(false);
      toast.success('Regrade request sent to your professor');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  useSubmitShortcut(!open && published && win.state !== 'closed' && !blocked && reason.length > 0, () => void send());

  const doWithdraw = async () => {
    if (!open) return;
    if (!(await confirm('Withdraw this request?', 'Your professor will no longer review it. You can send a new request while the window is open.', { confirmLabel: 'Withdraw', destructive: true }))) return;
    try {
      await withdraw.mutateAsync(open.id);
      toast.success('Request withdrawn');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <GradeContextCard ctx={ctx} />
      {!published ? (
        <EmptyState compact icon={Scale} title="No published grade yet" message="You can ask for a regrade once your professor publishes the grade." />
      ) : open ? (
        <Section title="Your open request">
          <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text size={13} weight="semibold">
                Sent {dateTimeLabel(open.created_at)}
              </Text>
              <WindowBadge endsAt={end} />
            </View>
            <Text variant="body">{open.reason}</Text>
            <Text variant="caption" color="muted">
              Waiting for your professor to decide. You will be notified.
            </Text>
            <Button label="Withdraw request" icon={Undo2} variant="secondary" loading={withdraw.isPending} onPress={() => void doWithdraw()} />
          </View>
        </Section>
      ) : win.state === 'closed' || blocked ? (
        <Card style={{ gap: 6 }}>
          <Text size={15} weight="semibold" accessibilityRole="header">
            The regrade window has closed
          </Text>
          <Text variant="meta" color="muted">
            {end && win.state === 'closed' ? `It closed on ${dateTimeLabel(end)}. ` : 'A regrade cannot be requested for this work right now. '}If you still think there is a mistake, talk to your professor directly.
          </Text>
        </Card>
      ) : (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text variant="section" accessibilityRole="header">
              Ask for a regrade
            </Text>
            <WindowBadge endsAt={end} />
          </View>
          <TextArea
            label="What should be reviewed?"
            required
            minLines={6}
            value={reason}
            onChangeText={setReason}
            maxLength={REGRADE_REASON_MAX}
            placeholder="Point to the specific question or criterion and say why you think the mark is not right."
            error={tried ? error : null}
            hint={`${reason.trim().length}/${REGRADE_REASON_MIN} characters minimum. A score can go up or down after review.`}
          />
          <Button label="Send request" icon={Send} full loading={request.isPending} onPress={() => void send()} />
          <Note>Your professor reads this request along with your original submission and rubric.</Note>
        </View>
      )}
      {history.length > 0 ? (
        <Section title="Earlier requests" card={false}>
          {history.map((r) => (
            <RegradeEntry key={r.id} r={r} />
          ))}
        </Section>
      ) : null}
    </>
  );
}

function StaffDecision({ ctx, requests, submissionId }: { ctx: RegradeContext; requests: RegradeRow[]; submissionId: string }) {
  const router = useRouter();
  const toast = useToast();
  const decide = useDecideRegrade();
  const open = requests.find((r) => r.status === 'open');
  const history = requests.filter((r) => r.id !== open?.id);
  const [decision, setDecision] = useState<'accept' | 'reject'>('accept');
  const [response, setResponse] = useState('');
  const [score, setScore] = useState(ctx.submission.score != null ? String(ctx.submission.score) : '');
  const [tried, setTried] = useState(false);
  const max = ctx.assignment?.points ?? null;
  const check = useMemo(() => validateDecision({ decision, response, newScore: score, maxScore: max }), [decision, response, score, max]);
  const invalid = !!check.response || !!check.newScore;

  const submit = async () => {
    setTried(true);
    if (invalid || !open) return;
    const verb = decision === 'accept' ? `Accept and set the score to ${check.score}` : 'Reject this request';
    if (!(await confirm(verb + '?', 'The student is notified with your written response. This cannot be undone.', { confirmLabel: decision === 'accept' ? 'Accept' : 'Reject', destructive: decision === 'reject' }))) return;
    try {
      await decide.mutateAsync({ requestId: open.id, decision, response, newScore: decision === 'accept' ? check.score : null });
      toast.success(decision === 'accept' ? 'Regrade accepted' : 'Regrade rejected');
      setResponse('');
      setTried(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  useSubmitShortcut(!!open && response.length > 0, () => void submit());

  return (
    <>
      <GradeContextCard ctx={ctx} />
      <Button label="Open the submission" icon={ExternalLink} variant="secondary" onPress={() => router.push({ pathname: '/submission/[id]', params: { id: submissionId } })} />
      {open ? (
        <View style={{ gap: 12 }}>
          <Section title="Student's request" card={false}>
            <RegradeEntry r={open} showStudent />
          </Section>
          <WindowBadge endsAt={open.window_ends_at} />
          <Text variant="section" accessibilityRole="header">
            Your decision
          </Text>
          <Segmented
            value={decision}
            onChange={setDecision}
            accessibilityLabel="Decision"
            options={[
              { value: 'accept', label: 'Accept' },
              { value: 'reject', label: 'Reject' },
            ]}
          />
          {decision === 'accept' ? (
            <TextField label="New score" required value={score} onChangeText={setScore} keyboardType="decimal-pad" inputMode="decimal" error={tried ? check.newScore : null} hint={max != null ? `Out of ${max}. Currently ${ctx.submission.score ?? '-'}.` : undefined} />
          ) : null}
          <TextArea label="Written response to the student" required minLines={4} value={response} onChangeText={setResponse} maxLength={2000} placeholder={decision === 'accept' ? 'What changed and why.' : 'Why the original mark stands.'} error={tried ? check.response : null} />
          <Button label={decision === 'accept' ? 'Accept request' : 'Reject request'} icon={decision === 'accept' ? Check : Ban} variant={decision === 'accept' ? 'primary' : 'danger'} full loading={decide.isPending} onPress={() => void submit()} />
        </View>
      ) : (
        <EmptyState compact icon={Scale} title="No open request" message="Nothing is waiting for a decision on this submission." />
      )}
      {history.length > 0 ? (
        <Section title="History" card={false}>
          {history.map((r) => (
            <RegradeEntry key={r.id} r={r} showStudent />
          ))}
        </Section>
      ) : null}
    </>
  );
}

/**
 * `/regrade/[submissionId]`. Students: grade, remaining window (live), reason form, withdraw, history.
 * Professors: the same context plus the request and a decision form that requires a written response.
 */
export function RegradeRequestScreen() {
  const { submissionId } = useLocalSearchParams<{ submissionId: string }>();
  const { me } = useProfile();
  const staff = !!me && me.role !== 'student';
  const ctx = useRegradeContext(submissionId, staff ? 'professor' : 'student');
  const reqs = useSubmissionRegrades(submissionId);
  const refresh = () => {
    void ctx.refetch();
    void reqs.refetch();
  };
  const title = staff ? 'Regrade review' : 'Regrade request';

  let body;
  if (ctx.isLoading || reqs.isLoading) {
    body = (
      <>
        <Skeleton height={140} round={18} />
        <SkeletonRows count={2} />
      </>
    );
  } else if ((ctx.isError && !ctx.data) || (reqs.isError && !reqs.data)) {
    body = <ErrorState error={ctx.error ?? reqs.error} onRetry={refresh} />;
  } else if (!ctx.data) {
    body = <EmptyState icon={Scale} title="Submission not found" message="It may have been removed or you may not have access to it." />;
  } else if (staff) {
    body = <StaffDecision ctx={ctx.data} requests={reqs.data ?? []} submissionId={submissionId} />;
  } else {
    body = <StudentForm ctx={ctx.data} requests={reqs.data ?? []} submissionId={submissionId} />;
  }

  return (
    <ScreenScaffold title={title} back width="narrow" onRefresh={refresh} refreshing={(ctx.isRefetching || reqs.isRefetching) && !ctx.isLoading}>
      {body}
    </ScreenScaffold>
  );
}

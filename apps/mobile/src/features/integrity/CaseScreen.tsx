/**
 * `/case/[id]`: an academic review. Students see their professor's note, can respond and read the outcome; they
 * never see who else is involved. Professors see the response and resolve. Calm and non-accusatory by design.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckCircle2, FileText, MessageSquare, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { TextArea } from '@/components/ui/forms';
import { ScreenScaffold, Section, Row } from '@/components/ui/layout';
import { Badge, Button, Chip, Note } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { dateTimeLabel } from '@/lib/format';
import { errorMessage } from '@/lib/errors';
import { readOne, view } from '@/lib/api/core';
import { useMyCase, useProfCase, useResolveCase, useRespondToCase, useRevisions } from '@/lib/api/integrity';
import { useMe } from '@/lib/api/profile';
import { useQuery } from '@tanstack/react-query';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius, space } from '@/theme/tokens';
import type { CaseOutcome } from '@/types/db';

import { CASE_OUTCOME_LABEL, CASE_STATUS_LABEL } from './copy';
import { ReplayPlayer } from './ReplayPlayer';

const OUTCOMES: CaseOutcome[] = ['cleared', 'warning', 'penalty', 'referred'];

function Block({ title, children }: { title: string; children: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4, backgroundColor: colors.surface2, borderRadius: radius.thumb, padding: space.md }}>
      <Text variant="caption" weight="semibold" color="muted">{title.toUpperCase()}</Text>
      <Text selectable color="text2">{children}</Text>
    </View>
  );
}

export function CaseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  if (me.isLoading) return <ScreenScaffold title="Academic review" back><Skeleton height={160} /></ScreenScaffold>;
  if (me.data?.role === 'student') return <StudentCase id={id} />;
  return <ProfessorCase id={id} />;
}

// ----------------------------------------------------------------------------------------------- student
function StudentCase({ id }: { id: string }) {
  const toast = useToast();
  const q = useMyCase(id);
  const respond = useRespondToCase();
  const [text, setText] = useState<string | null>(null);
  const c = q.data;
  // the student's own submission (for their own writing history; never anyone else's)
  const sub = useQuery({
    queryKey: ['integrity', 'my-sub', c?.assignment_id ?? 'none'],
    enabled: !!c,
    queryFn: () => readOne<{ id: string }>(view('v_my_submissions').eq('assignment_id', c!.assignment_id).limit(1)),
  });
  const revs = useRevisions(sub.data?.id);
  const [showHistory, setShowHistory] = useState(false);

  if (q.isLoading) return <ScreenScaffold title="Academic review" back><Skeleton height={200} /></ScreenScaffold>;
  if (q.isError) return <ScreenScaffold title="Academic review" back><ErrorState error={q.error} onRetry={() => q.refetch()} /></ScreenScaffold>;
  if (!c) return <ScreenScaffold title="Academic review" back><ErrorState message="This review could not be found." /></ScreenScaffold>;

  const draft = text ?? c.my_response ?? '';
  const resolved = c.status === 'resolved';
  const send = async () => {
    try {
      await respond.mutateAsync({ id: c.id, text: draft.trim() });
      toast.success('Your response was sent');
      setText(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <ScreenScaffold title="Academic review" subtitle={c.assignment_title} back width="reading" onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Badge label={CASE_STATUS_LABEL[c.status]} tone={resolved ? 'ok' : c.status === 'responded' ? 'accent' : 'warn'} icon={resolved ? CheckCircle2 : MessageSquare} />
        <Text variant="caption" color="muted">Opened {dateTimeLabel(c.created_at)}</Text>
      </View>
      <Note>
        This is a conversation, not a verdict. Your professor noticed something in your work for this assignment and would like to understand how you wrote it. Explain in your own words; nothing is decided without reading your response.
      </Note>

      <Section title="From your professor" card={false}>
        <Block title="Note">{c.professor_note || 'Your professor did not add a note. You can still respond below.'}</Block>
      </Section>

      <Section title="Your response" card={false}>
        {resolved ? (
          <Block title="What you wrote">{c.my_response || 'You did not send a response.'}</Block>
        ) : (
          <View style={{ gap: space.md }}>
            <TextArea
              label="Your response"
              hint="What did you do, what resources did you use, and who (if anyone) did you work with? Specifics help. Up to 5000 characters."
              value={draft}
              onChangeText={setText}
              minLines={7}
              maxLength={5000}
              placeholder="Walk through how you approached the work."
            />
            {respond.isError ? <Note>{errorMessage(respond.error)}</Note> : null}
            <Button label={c.status === 'responded' ? 'Update response' : 'Send response'} onPress={send} loading={respond.isPending} disabled={draft.trim().length === 0 || draft === (c.my_response ?? '')} full />
            {c.status === 'responded' ? <Text variant="caption" color="muted">Sent. You can update it until your professor resolves the review.</Text> : null}
          </View>
        )}
      </Section>

      {resolved ? (
        <Section title="Outcome" card={false}>
          <View style={{ gap: space.sm }}>
            <Badge label={c.outcome ? CASE_OUTCOME_LABEL[c.outcome] : 'Resolved'} tone={c.outcome === 'cleared' ? 'ok' : c.outcome === 'warning' ? 'warn' : 'neutral'} icon={ShieldCheck} />
            {c.resolution_note ? <Block title="Note from your professor">{c.resolution_note}</Block> : null}
          </View>
        </Section>
      ) : null}

      {sub.data && (revs.data?.length ?? 0) > 0 ? (
        <Section title="Your writing history" card={false}>
          {showHistory ? (
            <ReplayPlayer revisions={revs.data ?? []} height={300} />
          ) : (
            <View style={{ gap: space.sm }}>
              <Text variant="meta" color="muted">The Turnin editor kept {revs.data!.length} drafts of your work. You can replay them to remember how it grew. Only you and your professor can see this.</Text>
              <Button label="Show my drafts" icon={FileText} variant="secondary" onPress={() => setShowHistory(true)} />
            </View>
          )}
        </Section>
      ) : null}
    </ScreenScaffold>
  );
}

// --------------------------------------------------------------------------------------------- professor
function ProfessorCase({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const q = useProfCase(id);
  const resolve = useResolveCase();
  const [outcome, setOutcome] = useState<CaseOutcome | null>(null);
  const [note, setNote] = useState('');

  if (q.isLoading) return <ScreenScaffold title="Academic review" back><Skeleton height={200} /></ScreenScaffold>;
  if (q.isError) {
    return (
      <ScreenScaffold title="Academic review" back>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </ScreenScaffold>
    );
  }
  const c = q.data;
  if (!c) return <ScreenScaffold title="Academic review" back><ErrorState message="This review could not be found." /></ScreenScaffold>;
  const resolved = c.status === 'resolved';

  const submit = async () => {
    if (!outcome) return;
    if (outcome === 'penalty' || outcome === 'referred') {
      const ok = await confirm('Resolve with this outcome?', `${CASE_OUTCOME_LABEL[outcome]}. The student is notified with your note. Make sure you have read their response.`, { confirmLabel: 'Resolve', destructive: true });
      if (!ok) return;
    }
    try {
      await resolve.mutateAsync({ id: c.id, outcome, note: note.trim() || null });
      toast.success('Review resolved. The student has been notified.');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <ScreenScaffold title="Academic review" subtitle={`${c.student_name} · ${c.assignment_title}`} back width="reading" onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
        <Badge label={c.status === 'open' ? 'Waiting for the student' : c.status === 'responded' ? 'Student responded' : 'Resolved'} tone={resolved ? 'ok' : c.status === 'responded' ? 'accent' : 'warn'} />
        <Text variant="caption" color="muted">Opened {dateTimeLabel(c.created_at)}{c.responded_at ? ` · responded ${dateTimeLabel(c.responded_at)}` : ''}{c.resolved_at ? ` · resolved ${dateTimeLabel(c.resolved_at)}` : ''}</Text>
      </View>

      <Section title="Evidence" card>
        <Row title="Submission and integrity signals" secondary="Drafts, typing and paste attempts" icon={FileText} chevron onPress={() => router.push({ pathname: '/submission/[id]', params: { id: c.submission_id } })} />
        {c.match_id ? <Row title="Similarity match" secondary="Compare side by side" icon={ShieldCheck} chevron onPress={() => router.push({ pathname: '/similarity/[assignmentId]', params: { assignmentId: c.assignment_id, match: c.match_id! } })} /> : null}
      </Section>

      <Section title="Your note to the student" card={false}>
        <Block title="Note">{c.professor_note || 'No note was added.'}</Block>
      </Section>
      <Section title="Student response" card={false}>
        <Block title={c.student_name}>{c.student_response || 'No response yet.'}</Block>
      </Section>

      {resolved ? (
        <Section title="Outcome" card={false}>
          <View style={{ gap: space.sm }}>
            <Badge label={c.outcome ? CASE_OUTCOME_LABEL[c.outcome] : 'Resolved'} tone={c.outcome === 'cleared' ? 'ok' : 'neutral'} />
            {c.resolution_note ? <Block title="Your note">{c.resolution_note}</Block> : null}
          </View>
        </Section>
      ) : (
        <Section title="Resolve" card={false}>
          <View style={{ gap: space.md }}>
            {c.status === 'open' ? <Note>The student has not responded yet. You can still resolve the review.</Note> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }} accessibilityRole="radiogroup">
              {OUTCOMES.map((o) => (
                <Chip key={o} label={CASE_OUTCOME_LABEL[o]} selected={outcome === o} onPress={() => setOutcome(o)} />
              ))}
            </View>
            <TextArea label="Note to the student" hint="They will read this. Be specific about what you decided and why." value={note} onChangeText={setNote} minLines={4} maxLength={4000} />
            {resolve.isError ? <Note>{errorMessage(resolve.error)}</Note> : null}
            <Button label="Resolve review" onPress={submit} loading={resolve.isPending} disabled={!outcome} full />
          </View>
        </Section>
      )}
    </ScreenScaffold>
  );
}

export default CaseScreen;

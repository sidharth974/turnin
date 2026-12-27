/**
 * IntegrityPanel (professor): what the editor and the cohort comparison saw for one submission, in plain language.
 * It flags; the professor decides; the student can respond. Nothing here is proof.
 */
import { useRouter } from 'expo-router';
import { ChevronRight, Clock, Eye, Flag, Gavel, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { TextArea } from '@/components/ui/forms';
import { Section, Row } from '@/components/ui/layout';
import { Badge, Button, Note } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { errorMessage } from '@/lib/errors';
import { useCaseForSubmission, useIntegritySummary, useOpenCase, useRevisions, useSubmissionFlags, useSubmissionMatches, type IntegritySummaryRow, type SimilarityMatchesRow } from '@/lib/api/integrity';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { space } from '@/theme/tokens';

import { percentLabel, reasonText, RISK_HINT, RISK_LABEL, SIGNALS_DISCLAIMER } from './copy';
import { MatchBadge } from './MatchBadge';
import { ReplayPlayer } from './ReplayPlayer';

const fmtSeconds = (s: number) => (s < 120 ? `${s} s` : `${Math.round(s / 60)} min`);

export function IntegrityPanel({ submissionId }: { submissionId: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const sum = useIntegritySummary(submissionId);
  const revs = useRevisions(submissionId);
  const matches = useSubmissionMatches(submissionId);
  const flags = useSubmissionFlags(submissionId);
  const caseQ = useCaseForSubmission(submissionId);
  const openCase = useOpenCase();
  const [sheet, setSheet] = useState(false);
  const [note, setNote] = useState('');
  const [replay, setReplay] = useState(false);

  if (sum.isLoading) return <Skeleton height={180} />;
  if (sum.isError) return <ErrorState error={sum.error} onRetry={() => sum.refetch()} />;
  const s: IntegritySummaryRow | null = sum.data ?? null;
  if (!s) return <Note>No integrity data for this submission yet.</Note>;

  const Icon = s.risk === 'high' ? ShieldAlert : s.risk === 'medium' ? ShieldQuestion : ShieldCheck;
  const tone = s.risk === 'high' ? 'danger' : s.risk === 'medium' ? 'warn' : 'ok';
  const caseOpen = !!caseQ.data || !!flags.data?.flags.case_open;
  const mlist = (matches.data ?? []).filter((m) => m.status !== 'dismissed');

  const submitCase = async (match: SimilarityMatchesRow | null) => {
    try {
      const id = await openCase.mutateAsync({ match: match?.id ?? null, submission: submissionId, note: note.trim() || null });
      setSheet(false);
      setNote('');
      toast.success('Academic review opened. The student has been notified.');
      router.push({ pathname: '/case/[id]', params: { id } });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <View style={{ gap: space.lg }}>
      <Section title="Integrity" footer={SIGNALS_DISCLAIMER}>
        <Row
          leading={<Icon size={28} color={tone === 'danger' ? colors.danger : tone === 'warn' ? colors.warn : colors.ok} strokeWidth={1.8} />}
          title={RISK_LABEL[s.risk]}
          secondary={RISK_HINT[s.risk]}
          trailing={<Badge label={s.risk === 'high' ? 'High' : s.risk === 'medium' ? 'Medium' : 'Low'} tone={tone} icon={Icon} />}
        />
        {s.reasons.map((r) => <Row key={r} title={reasonText(r, s)} />)}
        <Row title="Typed in the editor" secondary="characters" value={String(s.typed_chars)} />
        <Row title="Paste blocked" secondary={`${s.paste_attempts} attempt${s.paste_attempts === 1 ? '' : 's'}`} value={`${s.blocked_paste_chars} chars`} />
        <Row title="Appeared without typing" secondary="characters in saved drafts" value={String(s.unexplained_chars)} />
        <Row title="Left the editor" secondary={fmtSeconds(s.blur_seconds) + ' away'} value={`${s.blur_count}×`} />
        <Row title="Active time" secondary={`${s.revisions} saved drafts · ${s.run_count} runs`} value={`${s.active_minutes} min`} />
      </Section>

      <Section title="Writing timeline" card={false}>
        {replay ? (
          revs.isLoading ? (
            <Skeleton height={200} />
          ) : revs.isError ? (
            <ErrorState error={revs.error} onRetry={() => revs.refetch()} />
          ) : (
            <>
              <ReplayPlayer revisions={revs.data ?? []} />
              <View style={{ alignItems: 'flex-start' }}>
                <Button label="Open full screen" variant="ghost" icon={Eye} onPress={() => router.push({ pathname: '/replay/[submissionId]', params: { submissionId } })} />
              </View>
            </>
          )
        ) : (
          <>
            <Text variant="meta" color="muted">
              Replay how the work grew, draft by draft, with the text added in each step highlighted. {s.revisions} saved {s.revisions === 1 ? 'draft' : 'drafts'}.
            </Text>
            <View style={{ alignItems: 'flex-start' }}>
              <Button label="Show timeline" icon={Clock} variant="secondary" onPress={() => setReplay(true)} disabled={s.revisions === 0} />
            </View>
          </>
        )}
      </Section>

      <Section title="Similar work" card={mlist.length > 0 && !matches.isLoading && !matches.isError}>
        {matches.isLoading ? (
          <Skeleton height={44} />
        ) : matches.isError ? (
          <ErrorState error={matches.error} onRetry={() => matches.refetch()} />
        ) : mlist.length === 0 ? (
          <Text variant="meta" color="muted">No similarity match involves this submission. Run the cohort check from the assignment to compare all submissions.</Text>
        ) : (
          mlist.map((m) => {
            const mine = m.submission_a === submissionId ? 'a' : 'b';
            const other = mine === 'a' ? m.name_b : m.name_a;
            return (
              <Row
                key={m.id}
                title={other}
                secondary={`${m.kind === 'code' ? 'Code' : 'Text'} · ${m.status === 'confirmed' ? 'confirmed' : 'open'}`}
                icon={Flag}
                trailing={<MatchBadge score={m.score} />}
                chevron
                onPress={() => router.push({ pathname: '/similarity/[assignmentId]', params: { assignmentId: m.assignment_id, match: m.id } })}
              />
            );
          })
        )}
      </Section>

      <Section title="Academic review" card={false}>
        {caseOpen ? (
          <>
            <Text variant="meta" color="text2">A review is already open for this submission.</Text>
            {caseQ.data ? (
              <View style={{ alignItems: 'flex-start' }}>
                <Button label="Open the review" icon={ChevronRight} variant="secondary" onPress={() => router.push({ pathname: '/case/[id]', params: { id: caseQ.data!.id } })} />
              </View>
            ) : null}
          </>
        ) : (
          <>
            <Text variant="meta" color="muted">Open a review to ask the student to explain, with a note. They are told that a review exists and can respond. The other student in a match is never named to them.</Text>
            <View style={{ alignItems: 'flex-start' }}>
              <Button label="Open an academic review" icon={Gavel} variant="secondary" onPress={() => setSheet(true)} />
            </View>
          </>
        )}
      </Section>

      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Open an academic review">
        <View style={{ gap: space.md, paddingBottom: space.md }}>
          <Text variant="meta" color="muted">Write what you noticed and what you would like the student to explain. Keep it factual: the student will read this.</Text>
          <TextArea label="Note to the student" value={note} onChangeText={setNote} minLines={4} maxLength={4000} placeholder="For example: Your solution and another submission share a long identical block. Could you walk me through how you wrote it?" />
          {mlist.length > 0 ? <Text variant="caption" color="muted">Linked to the strongest match ({percentLabel(mlist[0]!.score)}).</Text> : null}
          {openCase.isError ? <Note>{errorMessage(openCase.error)}</Note> : null}
          <Button label="Open review" icon={Gavel} loading={openCase.isPending} onPress={() => submitCase(mlist[0] ?? null)} full />
        </View>
      </Sheet>
    </View>
  );
}

export default IntegrityPanel;

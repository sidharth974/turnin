import { useLocalSearchParams } from 'expo-router';
import { Clock, Copy, RotateCcw, Save, Send } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { TextArea, TextField } from '@/components/ui/forms';
import { Row, ScreenScaffold, Section, useBreakpoint } from '@/components/ui/layout';
import { Tabs } from '@/components/ui/tabs';
import { Badge, Button, IconButton, PadContext } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { StatusPill } from '@/components/ui/status-pill';
import { Text } from '@/components/ui/text';
import { SubmissionView } from '@/features/coursework/SubmissionView';
import { IntegrityPanel } from '@/features/integrity/IntegrityPanel';
import { useAssignment, useQuizKeys, useQuizQuestions } from '@/lib/api/assignments';
import { useGradeSubmission, useReturnSubmission, useSubmission, useSubmissionVersions } from '@/lib/api/submissions';
import { errorMessage } from '@/lib/errors';
import { dateTimeLabel, formatScore } from '@/lib/format';
import { applyPenalty, clampScore, normalizeRubricScores, parseScoreInput, rubricTotal, type RubricScore } from '@/lib/grading';
import { copyOrShare } from '@/lib/share';
import { shortHash } from '@/lib/submission-rules';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** Grade one submission: content, integrity, rubric, score, feedback, publish or return for rework. */
export function SubmissionReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const { colors } = useTheme();
  const { isWide } = useBreakpoint();
  const sq = useSubmission(id);
  const s = sq.data ?? null;
  const aq = useAssignment(s?.assignment_id);
  const a = aq.data ?? null;
  const questions = useQuizQuestions(a?.kind === 'quiz' ? a.id : undefined);
  const keys = useQuizKeys(a?.kind === 'quiz' ? a.id : undefined);
  const versions = useSubmissionVersions(s?.id);
  const grade = useGradeSubmission();
  const ret = useReturnSubmission();

  const [scoreText, setScoreText] = useState('');
  const [rubric, setRubric] = useState<Record<string, RubricScore>>({});
  const [feedback, setFeedback] = useState('');
  const [retOpen, setRetOpen] = useState(false);
  const [note, setNote] = useState('');
  const [tab, setTab] = useState<'work' | 'history'>('work');
  const seeded = useRef<string | null>(null);

  useEffect(() => {
    if (!s || !a || seeded.current === `${s.id}:${s.updated_at}`) return;
    if (seeded.current?.startsWith(s.id)) return; // do not clobber edits on refetch
    seeded.current = `${s.id}:${s.updated_at}`;
    const prev = normalizeRubricScores(s.rubric_scores);
    setRubric(Object.fromEntries(prev.map((r) => [r.id, r])));
    const initial = s.score ?? s.auto_score;
    setScoreText(initial != null ? String(initial) : '');
    setFeedback(s.feedback ?? '');
  }, [s, a]);

  const rubricItems = useMemo(() => a?.rubric ?? [], [a?.rubric]);
  const hasRubric = rubricItems.length > 0;
  const rubricSum = useMemo(() => rubricTotal(rubricItems, Object.values(rubric)), [rubricItems, rubric]);
  const score = hasRubric ? rubricSum : parseScoreInput(scoreText);
  const over = score != null && a ? score > a.points : false;
  const penalty = s?.penalty_pct ?? s?.flags?.penalty_pct ?? 0;

  if (sq.isLoading) {
    return (
      <ScreenScaffold title="Submission" back>
        <Skeleton height={60} />
        <Skeleton height={260} />
      </ScreenScaffold>
    );
  }
  if (sq.isError || !s) {
    return (
      <ScreenScaffold title="Submission" back>
        {sq.isError ? <ErrorState error={sq.error} onRetry={() => void sq.refetch()} /> : <EmptyState title="Submission not found" message="It may not be in one of your courses." />}
      </ScreenScaffold>
    );
  }

  const canGrade = s.status === 'submitted' || s.status === 'graded';
  const doSave = async (publish: boolean) => {
    if (score == null) return toast.error('Enter a score first.');
    if (a && (score < 0 || score > a.points)) return toast.error(`Score must be between 0 and ${a.points}.`);
    try {
      await grade.mutateAsync({ submissionId: s.id, score, feedback: feedback.trim() || null, rubricScores: hasRubric ? rubricItems.map((r) => ({ id: r.id, points: clampScore(rubric[r.id]?.points ?? 0, r.points), ...(rubric[r.id]?.comment ? { comment: rubric[r.id].comment } : null) })) : null, publish });
      toast.success(publish ? 'Grade published' : 'Grade saved');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const doReturn = async () => {
    try {
      await ret.mutateAsync({ submissionId: s.id, note: note.trim() || null });
      setRetOpen(false);
      toast.success('Sent back to the student');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const published = !!s.grade_published_at;

  const gradePanel = (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Text variant="section" style={{ flex: 1 }}>
          Grade
        </Text>
        <StatusPill status={s.status === 'graded' && !published ? 'graded' : s.my_status} compact label={s.status === 'graded' ? (published ? 'Published' : 'Not published') : undefined} />
      </View>
      {s.auto_score != null && a ? (
        <Text variant="meta" color="muted">
          Auto score: {formatScore(s.auto_score, a.points)}
        </Text>
      ) : null}
      {hasRubric ? (
        <View style={{ gap: 10 }}>
          {rubricItems.map((r) => (
            <View key={r.id} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text size={14} weight="medium" style={{ flex: 1 }}>
                  {r.label}
                </Text>
                <TextField
                  style={{ width: 84 }}
                  accessibilityLabel={`${r.label} points out of ${r.points}`}
                  value={rubric[r.id] ? String(rubric[r.id].points) : ''}
                  placeholder="0"
                  onChangeText={(v) => setRubric((m) => ({ ...m, [r.id]: { ...(m[r.id] ?? { id: r.id }), id: r.id, points: Math.min(r.points, parseScoreInput(v) ?? 0) } }))}
                  keyboardType="decimal-pad"
                  editable={canGrade}
                  trailing={<Text variant="caption" color="muted">/{r.points}</Text>}
                />
              </View>
              <TextField accessibilityLabel={`Comment for ${r.label}`} value={rubric[r.id]?.comment ?? ''} onChangeText={(v) => setRubric((m) => ({ ...m, [r.id]: { ...(m[r.id] ?? { id: r.id, points: 0 }), comment: v } }))} placeholder="Comment (optional)" editable={canGrade} />
            </View>
          ))}
          <Text size={15} weight="bold">
            Total {formatScore(rubricSum, a?.points)}
          </Text>
        </View>
      ) : (
        <TextField label={`Score${a ? ` (out of ${a.points})` : ''}`} value={scoreText} onChangeText={setScoreText} keyboardType="decimal-pad" editable={canGrade} error={over ? `Cannot exceed ${a?.points}` : null} />
      )}
      {penalty > 0 && score != null && a ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface2, borderRadius: radius.field, padding: 10 }}>
          <Clock size={16} color={colors.warn} strokeWidth={2} />
          <Text variant="meta" color="text2" style={{ flex: 1 }}>
            Late: {penalty}% penalty would give {formatScore(applyPenalty(score, penalty), a.points)}
          </Text>
          {!hasRubric ? <Button label="Apply" compact variant="secondary" onPress={() => setScoreText(String(applyPenalty(score, penalty)))} /> : null}
        </View>
      ) : null}
      <TextArea label="Feedback to the student" value={feedback} onChangeText={setFeedback} minLines={4} editable={canGrade} hint="Supports **bold**, lists and `code`." />
      {canGrade ? (
        <View style={{ gap: 8 }}>
          <Button label={published ? 'Update and keep published' : 'Save and publish'} icon={Send} onPress={async () => { if (published || (await confirm('Publish this grade?', 'The student is notified and sees the score and feedback now.', { confirmLabel: 'Publish' }))) void doSave(true); }} loading={grade.isPending} full />
          {!published ? <Button label="Save draft grade" icon={Save} variant="secondary" onPress={() => doSave(false)} loading={grade.isPending} full /> : null}
          <Button label="Return for rework" icon={RotateCcw} variant="ghost" onPress={() => setRetOpen(true)} full />
        </View>
      ) : s.status === 'returned' ? (
        <Text variant="meta" color="muted">
          Returned to the student{s.returned_note ? `: ${s.returned_note}` : '.'}
        </Text>
      ) : null}
    </View>
  );

  const versionList = (
    <Section title="Versions and receipts">
      {(versions.data ?? []).length === 0 ? <Row title="No versions recorded" /> : null}
      {(versions.data ?? []).map((v) => (
        <Row key={v.version} title={`Version ${v.version}${v.version === s.version ? ' (current)' : ''}`} secondary={`${dateTimeLabel(v.submitted_at)} · receipt ${shortHash(v.receipt_hash)}`} trailing={<IconButton icon={Copy} label={`Copy receipt of version ${v.version}`} onPress={() => void copyOrShare(v.receipt_hash).then((r) => r === 'copied' && toast.success('Receipt copied'))} />} />
      ))}
    </Section>
  );

  const content = (
    <View style={{ gap: 24 }}>
      {a ? <SubmissionView kind={a.kind} content={s} questions={questions.data} keys={keys.data} /> : <Skeleton height={160} />}
      <IntegrityPanel submissionId={s.id} />
    </View>
  );

  return (
    <ScreenScaffold title={s.student_name} subtitle={`${s.roll_no ?? ''}${s.roll_no ? ' · ' : ''}${a?.title ?? ''}`} back width="wide" onRefresh={() => void sq.refetch()} refreshing={sq.isRefetching}>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {s.is_late ? <Badge label={`Late${s.flags?.late_days ? ` ${s.flags.late_days}d` : ''}`} tone="warn" icon={Clock} /> : null}
        <Text variant="meta" color="muted">
          {[s.submitted_at ? `Submitted ${dateTimeLabel(s.submitted_at)}` : null, s.version > 1 ? `Version ${s.version}` : null].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {isWide ? (
        <View style={{ flexDirection: 'row', gap: 40, alignItems: 'flex-start' }}>
          <PadContext.Provider value={0}>
            <View style={{ flex: 1.5, minWidth: 0, gap: 24 }}>
              {content}
              {versionList}
            </View>
          </PadContext.Provider>
          <View style={{ flex: 1, minWidth: 0 }}>{gradePanel}</View>
        </View>
      ) : (
        <>
          {gradePanel}
          <Tabs tabs={[{ key: 'work', label: 'Work' }, { key: 'history', label: 'Versions' }]} value={tab} onChange={setTab} />
          {tab === 'work' ? content : versionList}
        </>
      )}
      <Sheet visible={retOpen} onClose={() => setRetOpen(false)} title="Return for rework">
        <View style={{ gap: 12, padding: 10 }}>
          <Text variant="meta" color="muted">
            The student gets the work back as a draft and a few days to fix it. Say what needs changing.
          </Text>
          <TextArea label="Note to the student" value={note} onChangeText={setNote} minLines={3} maxLength={2000} />
          <Button label="Send back" icon={RotateCcw} onPress={doReturn} loading={ret.isPending} full />
        </View>
      </Sheet>
    </ScreenScaffold>
  );
}

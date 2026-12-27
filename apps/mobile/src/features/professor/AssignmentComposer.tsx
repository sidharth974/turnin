import { Eye, Save, Send } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { DateTimeField } from '@/components/ui/datetime-field';
import { Skeleton } from '@/components/ui/feedback';
import { FilePickerRow } from '@/components/ui/file-picker-row';
import { Field, Segmented, TextArea, TextField } from '@/components/ui/forms';
import { Markdownish } from '@/components/ui/markdownish';
import { ScreenScaffold, Section, useBreakpoint } from '@/components/ui/layout';
import { Button, Chip, Switch } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { CodeSetup } from '@/features/professor/composer/CodeSetup';
import { QuizBuilder } from '@/features/professor/composer/QuizBuilder';
import { RubricBuilder } from '@/features/professor/composer/RubricBuilder';
import { useLanguages, useQuizKeys, useQuizQuestions, useSaveAssignment, useTestCases, type AssignmentRow } from '@/lib/api/assignments';
import { useAttachmentUploader, type UploadItem } from '@/lib/api/uploads';
import { draftFromAssignment, draftToPayload, emptyDraft, KIND_HINT, KIND_LABEL, statusForPublish, testsPayload, validateDraft, type AssignmentDraft, type AssignmentKind } from '@/lib/composer';
import { errorMessage } from '@/lib/errors';
import { dateTimeLabel } from '@/lib/format';
import { draftQuestionsFrom, questionsPayload, validateQuestions } from '@/lib/quiz';
import { roundUpMinutes } from '@/lib/datetime';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** Create or edit an assignment. Full screen on narrow, form + live preview on wide. */
export function AssignmentComposer({ courseId, assignment, onDone, onCancel }: { courseId: string; assignment?: AssignmentRow | null; onDone: (id: string) => void; onCancel: () => void }) {
  const { colors } = useTheme();
  const { isWide } = useBreakpoint();
  const toast = useToast();
  const editing = !!assignment;
  const tests = useTestCases(assignment?.kind === 'code' ? assignment.id : undefined);
  const quiz = useQuizQuestions(assignment?.kind === 'quiz' ? assignment.id : undefined);
  const keys = useQuizKeys(assignment?.kind === 'quiz' ? assignment.id : undefined);
  const langs = useLanguages();
  const save = useSaveAssignment();
  const up = useAttachmentUploader({ scope: 'assignment', ref: courseId, limits: { maxFiles: 10, maxBytes: 50 * 1_048_576 } });
  const [draft, setDraft] = useState<AssignmentDraft>(() => emptyDraft('written'));
  const [ready, setReady] = useState(!editing);
  const [showPreview, setShowPreview] = useState(false);
  const [submitted, setSubmitted] = useState<'draft' | 'publish' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const seeded = useRef(false);
  const [now] = useState(() => Date.now());

  const dependenciesReady = !editing || (assignment!.kind === 'code' ? tests.isFetched : assignment!.kind === 'quiz' ? quiz.isFetched && keys.isFetched : true);
  const reset = up.reset;
  useEffect(() => {
    if (!editing || seeded.current || !dependenciesReady || !assignment) return;
    seeded.current = true;
    const t = (tests.data ?? []).map((x) => ({ name: x.name, stdin: x.stdin, expected_stdout: x.expected_stdout, is_hidden: x.is_hidden, points: String(x.points), compare: x.compare }));
    setDraft(draftFromAssignment(assignment, t, draftQuestionsFrom(quiz.data ?? [], keys.data ?? [])));
    reset((assignment.attachments ?? []).map((a): UploadItem => ({ key: a.id, name: a.name, size: a.size, mime: a.mime, status: 'ready', progress: 1, attachmentId: a.id })));
    setReady(true);
  }, [editing, dependenciesReady, assignment, tests.data, quiz.data, keys.data, reset]);

  const set = (p: Partial<AssignmentDraft>) => setDraft((d) => ({ ...d, ...p }));
  const status = assignment?.status;
  const locked = !!assignment && assignment.status !== 'draft' && assignment.status !== 'scheduled';
  const errors = useMemo(() => (submitted ? validateDraft(draft, submitted) : {}), [draft, submitted]);
  const changeKind = (k: AssignmentKind) => {
    const fresh = emptyDraft(k);
    set({ kind: k, tests: k === 'code' ? (draft.tests.length ? draft.tests : fresh.tests) : [], questions: k === 'quiz' ? (draft.questions.length ? draft.questions : fresh.questions) : [], max_files: fresh.max_files });
  };

  const run = async (mode: 'draft' | 'publish') => {
    setSubmitted(mode);
    setErr(null);
    const e = validateDraft(draft, mode);
    if (Object.keys(e).length) {
      toast.error(Object.values(e)[0] as string);
      return;
    }
    const filled = draft.questions.filter((q) => q.prompt.trim());
    if (draft.kind === 'quiz' && filled.length && validateQuestions(filled).length) {
      toast.error(validateQuestions(filled)[0]);
      return;
    }
    try {
      const payloadStatus = mode === 'draft' ? 'draft' : statusForPublish(draft);
      const body = draftToPayload(draft, payloadStatus, up.ids, editing);
      const id = await save.mutateAsync({
        id: assignment?.id,
        course_id: courseId,
        payload: body,
        questions: draft.kind === 'quiz' && filled.length && !locked ? questionsPayload(filled) : null,
        tests: draft.kind === 'code' ? testsPayload(draft.tests) : null,
        publishNow: editing && mode === 'publish' && status !== 'published',
      });
      toast.success(mode === 'draft' ? 'Draft saved' : editing && status === 'published' ? 'Changes saved' : payloadStatus === 'scheduled' ? 'Scheduled' : 'Published');
      onDone(id);
    } catch (x) {
      setErr(errorMessage(x));
    }
  };

  if (!ready) {
    return (
      <ScreenScaffold title="Edit assignment" back onBack={onCancel}>
        <Skeleton height={48} />
        <Skeleton height={200} />
      </ScreenScaffold>
    );
  }

  const preview = (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, padding: 18, gap: 10 }}>
      <Text size={12} weight="semibold" color="muted" style={{ letterSpacing: 0.9, textTransform: 'uppercase' }}>
        Student view
      </Text>
      <Text variant="section" accessibilityRole="header">
        {draft.title || 'Untitled assignment'}
      </Text>
      <Text variant="meta" color="muted">
        {KIND_LABEL[draft.kind]} · {draft.points || 0} points · {draft.due_at ? `due ${dateTimeLabel(draft.due_at)}` : 'no deadline'}
      </Text>
      {draft.instructions.trim() ? <Markdownish text={draft.instructions} /> : <Text variant="meta" color="muted">Instructions will show here.</Text>}
    </View>
  );

  const form = (
    <View style={{ gap: 18 }}>
      {!editing ? (
        <Field label="Type" hint={KIND_HINT[draft.kind]}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(['written', 'file', 'code', 'quiz'] as AssignmentKind[]).map((k) => (
              <Chip key={k} label={KIND_LABEL[k]} selected={draft.kind === k} onPress={() => changeKind(k)} />
            ))}
          </View>
        </Field>
      ) : (
        <Text variant="meta" color="muted">
          {KIND_LABEL[draft.kind]} assignment{locked ? ' · published, so some settings are locked' : ''}
        </Text>
      )}
      <TextField label="Title" value={draft.title} onChangeText={(v) => set({ title: v })} maxLength={200} required error={errors.title} />
      <Field label="Instructions" hint="Supports **bold**, *italic*, lists, `code`, headings and links.">
        {isWide ? null : <Segmented accessibilityLabel="Instructions mode" options={[{ value: 'edit', label: 'Write' }, { value: 'preview', label: 'Preview' }]} value={showPreview ? 'preview' : 'edit'} onChange={(v) => setShowPreview(v === 'preview')} />}
        {showPreview && !isWide ? <View style={{ backgroundColor: colors.surface, borderRadius: radius.field, padding: 14 }}><Markdownish text={draft.instructions || '_Nothing yet_'} /></View> : <TextArea value={draft.instructions} onChangeText={(v) => set({ instructions: v })} minLines={8} accessibilityLabel="Instructions" />}
      </Field>
      <FilePickerRow label="Attachments for students" items={up.items} onPick={up.add} onRemove={up.remove} />
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <TextField style={{ width: 120 }} label="Points" value={draft.points} onChangeText={(v) => set({ points: v })} keyboardType="decimal-pad" error={errors.points} />
      </View>

      <Section title="Schedule" card={false}>
        <DateTimeField label="Publish at (optional)" value={draft.publish_at} onChange={(v) => set({ publish_at: v })} clearable minimum={new Date()} error={errors.publish_at} />
        <DateTimeField label="Deadline" value={draft.due_at} onChange={(v) => set({ due_at: v })} clearable minimum={roundUpMinutes(new Date())} error={errors.due_at} />
      </Section>

      <Section title="Late and resubmission" card={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text size={15} style={{ flex: 1 }}>
            Accept late submissions
          </Text>
          <Switch value={draft.allow_late} onValueChange={(v) => set({ allow_late: v })} accessibilityLabel="Accept late submissions" />
        </View>
        {draft.allow_late ? (
          <>
            <TextField label="Penalty per day late (%)" value={draft.penalty_per_day} onChangeText={(v) => set({ penalty_per_day: v })} keyboardType="decimal-pad" error={errors.penalty} />
            <DateTimeField label="Last moment to submit (optional)" value={draft.cutoff_at} onChange={(v) => set({ cutoff_at: v })} clearable error={errors.cutoff_at} />
          </>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text size={15} style={{ flex: 1 }}>
            Let students unsubmit and resubmit
          </Text>
          <Switch value={draft.allow_resubmit} onValueChange={(v) => set({ allow_resubmit: v })} accessibilityLabel="Allow resubmission" />
        </View>
      </Section>

      {draft.kind === 'written' || draft.kind === 'file' ? (
        <Section title={draft.kind === 'file' ? 'File rules' : 'Answer rules'} card={false}>
          {draft.kind === 'written' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text size={15} style={{ flex: 1 }}>
                Typed answer required (attachments alone are not enough)
              </Text>
              <Switch value={draft.require_text} onValueChange={(v) => set({ require_text: v })} accessibilityLabel="Typed answer required" />
            </View>
          ) : null}
          <TextField label="Allowed file types" value={draft.allowed_ext} onChangeText={(v) => set({ allowed_ext: v })} placeholder="pdf, png, docx (empty = all safe types)" autoCapitalize="none" autoCorrect={false} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextField style={{ flex: 1 }} label="Max files" value={draft.max_files} onChangeText={(v) => set({ max_files: v })} keyboardType="number-pad" error={errors.files} />
            <TextField style={{ flex: 1 }} label="Max size (MB)" value={draft.max_mb} onChangeText={(v) => set({ max_mb: v })} keyboardType="number-pad" error={errors.limits} />
          </View>
        </Section>
      ) : null}

      {draft.kind === 'code' ? (
        <Section title="Code setup" card={false}>
          <CodeSetup draft={draft} set={set} languages={langs.data ?? []} errors={{ tests: errors.tests, starter: errors.starter, limits: errors.limits }} />
        </Section>
      ) : null}

      {draft.kind === 'quiz' ? (
        <Section title="Questions" card={false}>
          {locked ? <Text variant="meta" color="muted">Questions cannot be changed once the quiz is published.</Text> : null}
          <View pointerEvents={locked ? 'none' : 'auto'} style={{ opacity: locked ? 0.6 : 1, gap: 12 }}>
            <QuizBuilder questions={draft.questions} onChange={(q) => set({ questions: q })} error={errors.questions} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text size={15}>Hold results for review</Text>
              <Text variant="caption" color="muted">
                Quizzes grade instantly by default. Turn on to publish scores yourself.
              </Text>
            </View>
            <Switch value={draft.hold_quiz_results} onValueChange={(v) => set({ hold_quiz_results: v })} accessibilityLabel="Hold quiz results" />
          </View>
        </Section>
      ) : null}

      {draft.kind !== 'quiz' ? (
        <Section title="Rubric (optional)" card={false}>
          <RubricBuilder items={draft.rubric} onChange={(r) => set({ rubric: r })} error={errors.rubric} />
        </Section>
      ) : null}
      {err ? (
        <Text variant="meta" color="danger" accessibilityRole="alert">
          {err}
        </Text>
      ) : null}
    </View>
  );

  const willSchedule = !!draft.publish_at && new Date(draft.publish_at).getTime() > now && !editing;
  const footer = (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {!locked ? <Button label={status === 'scheduled' ? 'Save' : 'Save draft'} icon={Save} variant="secondary" onPress={() => run('draft')} disabled={save.isPending || up.busy} style={{ flex: 1 }} /> : null}
      <Button label={locked ? 'Save changes' : editing ? 'Publish now' : willSchedule ? 'Schedule' : 'Publish'} icon={Send} onPress={() => run('publish')} loading={save.isPending} disabled={up.busy} style={{ flex: 1 }} />
    </View>
  );

  return (
    <ScreenScaffold title={editing ? 'Edit assignment' : 'New assignment'} back onBack={onCancel} width={isWide ? 'wide' : 'reading'} footer={footer}>
      {isWide ? (
        <View style={{ flexDirection: 'row', gap: 24, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.2 }}>{form}</View>
          <View style={{ flex: 1, position: 'sticky' as never, top: 8, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Eye size={16} color={colors.muted} strokeWidth={1.8} />
              <Text variant="meta" color="muted">
                Live preview
              </Text>
            </View>
            {preview}
          </View>
        </View>
      ) : (
        form
      )}
    </ScreenScaffold>
  );
}

import { useLocalSearchParams, useRouter } from 'expo-router';
import { Lightbulb, Send } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { EmptyState } from '@/components/ui/feedback';
import { FilePickerRow } from '@/components/ui/file-picker-row';
import { Segmented, TextArea, TextField } from '@/components/ui/forms';
import { Row, ScreenScaffold, Section } from '@/components/ui/layout';
import { Button, Card, Switch } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { ChipRow, DoubtStatusBadge, Hint } from '@/features/doubts/DoubtParts';
import { useCourses } from '@/lib/api/courses';
import { useAskDoubt, useAssignmentOptions, useSimilarDoubts } from '@/lib/api/doubts';
import { useAttachmentUploader } from '@/lib/api/uploads';
import { DOUBT_BODY_MAX, DOUBT_TITLE_MAX, similarQueryText, validateDoubt, type DoubtVisibility } from '@/lib/doubts';
import { errorMessage } from '@/lib/errors';
import { useDebounced } from '@/lib/use-debounced';
import { useSubmitShortcut } from '@/lib/use-submit-shortcut';
import { useProfile } from '@/providers/profile-provider';
import { useToast } from '@/providers/toast-provider';

/**
 * `/doubt/new?course=&assignment=`: ask a doubt. Shows similar existing doubts (debounced `similar_doubts`) before posting,
 * explains who sees what (the professor always sees who asked), and takes attachments through the standard uploader.
 */
export function AskDoubtScreen() {
  const router = useRouter();
  const toast = useToast();
  const { me } = useProfile();
  const params = useLocalSearchParams<{ course?: string; assignment?: string }>();
  const courses = useCourses();
  const myCourses = (courses.data ?? []).filter((c) => c.my_role !== 'professor');
  const [courseId, setCourseId] = useState<string | null>(params.course ?? null);
  const effectiveCourse = courseId ?? (myCourses.length === 1 ? myCourses[0].id : null);
  const assignments = useAssignmentOptions(effectiveCourse);
  const [assignmentId, setAssignmentId] = useState<string | null>(params.assignment ?? null);
  const [pickAssignment, setPickAssignment] = useState(false);
  const [ref, setRef] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<DoubtVisibility>('public');
  const [anonymous, setAnonymous] = useState(false);
  const [tried, setTried] = useState(false);
  const ask = useAskDoubt();
  const up = useAttachmentUploader({ scope: 'doubt', ref: effectiveCourse ?? undefined });

  const debounced = useDebounced(similarQueryText(title, body), 600);
  const similar = useSimilarDoubts(effectiveCourse, debounced);
  const suggestions = (similar.data ?? []).slice(0, 5);

  const errors = useMemo(() => validateDoubt({ title, body, questionRef: ref }), [title, body, ref]);
  const invalid = Object.keys(errors).length > 0 || !effectiveCourse;
  const assignmentName = assignments.data?.find((a) => a.id === assignmentId)?.title;

  const submit = async () => {
    setTried(true);
    if (invalid || up.busy || ask.isPending || !effectiveCourse) return;
    try {
      const id = await ask.mutateAsync({ courseId: effectiveCourse, assignmentId, questionRef: ref || null, title, body, visibility, anonymous: anonymous && visibility === 'public', attachmentIds: up.ids });
      toast.success('Doubt posted');
      router.replace({ pathname: '/doubt/[id]', params: { id } });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  useSubmitShortcut(title.length > 0 || body.length > 0, () => void submit());

  if (me && me.role !== 'student') {
    return (
      <ScreenScaffold title="Ask a doubt" back width="reading">
        <EmptyState title="Students ask doubts" message="You answer them from the doubt inbox." action={<Button label="Open inbox" onPress={() => router.replace('/doubts')} />} />
      </ScreenScaffold>
    );
  }

  return (
    <ScreenScaffold
      title="Ask a doubt"
      back
      width="reading"
      footer={<Button label="Post doubt" icon={Send} full loading={ask.isPending} disabled={up.busy} onPress={() => void submit()} />}>
      {myCourses.length > 1 ? (
        <View style={{ gap: 8 }}>
          <Text size={13} weight="semibold" color="text2">
            Course
          </Text>
          <ChipRow options={myCourses.map((c) => ({ value: c.id, label: c.code }))} value={effectiveCourse ?? ''} onChange={(v) => { setCourseId(v); setAssignmentId(null); }} />
          {tried && !effectiveCourse ? (
            <Text variant="caption" color="danger" accessibilityRole="alert">
              Choose the course this doubt is about.
            </Text>
          ) : null}
        </View>
      ) : null}

      <Section>
        <Row title="Assignment" secondary="Optional: link the doubt to one assignment" value={assignmentName ?? (assignmentId ? 'Selected' : 'General question')} disabled={!effectiveCourse} onPress={() => setPickAssignment(true)} />
      </Section>

      <TextField label="Title" required value={title} onChangeText={setTitle} placeholder="One line: what are you stuck on?" maxLength={DOUBT_TITLE_MAX} error={tried ? errors.title : null} />
      <TextField label="Question or line reference" hint='Optional, e.g. "Q3" or "line 14 of main.py"' value={ref} onChangeText={setRef} placeholder="Q3" maxLength={60} error={tried ? errors.questionRef : null} />
      <TextArea label="Details" required minLines={6} value={body} onChangeText={setBody} placeholder="What have you tried? What did you expect, and what happened?" maxLength={DOUBT_BODY_MAX} error={tried ? errors.body : null} />

      {suggestions.length > 0 ? (
        <Section title="Already asked? Check these first" footer="Tap one to read it. Your draft stays here.">
          {suggestions.map((d) => (
            <Row key={d.id} icon={Lightbulb} title={d.title} secondary={`${d.reply_count} ${d.reply_count === 1 ? 'reply' : 'replies'}`} trailing={<DoubtStatusBadge status={d.status} />} onPress={() => router.push({ pathname: '/doubt/[id]', params: { id: d.id } })} />
          ))}
        </Section>
      ) : null}

      <FilePickerRow items={up.items} onPick={up.add} onRemove={up.remove} disabled={!effectiveCourse} />

      <View style={{ gap: 10 }}>
        <Text size={13} weight="semibold" color="text2">
          Who can see this
        </Text>
        <Segmented
          value={visibility}
          onChange={setVisibility}
          accessibilityLabel="Visibility"
          options={[
            { value: 'public', label: 'Whole course' },
            { value: 'private', label: 'Professor only' },
          ]}
        />
        <Hint>{visibility === 'private' ? 'Only your professor (and TAs) can read this doubt and its replies.' : 'Classmates in this course can read it and reply, which helps others with the same question.'}</Hint>
      </View>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text size={15} weight="medium">
              Hide my name from classmates
            </Text>
            <Text variant="caption" color="muted">
              {visibility === 'private' ? 'Not needed: a professor-only doubt is never shown to classmates.' : 'Classmates will see "Anonymous". Your professor always sees who asked, so they can help you and keep the board fair.'}
            </Text>
          </View>
          <Switch value={anonymous && visibility === 'public'} onValueChange={setAnonymous} disabled={visibility === 'private'} accessibilityLabel="Hide my name from classmates" />
        </View>
      </Card>

      <Sheet visible={pickAssignment} onClose={() => setPickAssignment(false)} title="Which assignment?">
        <SheetAction label="General question" subtitle="Not about a specific assignment" selected={!assignmentId} onPress={() => { setAssignmentId(null); setPickAssignment(false); }} />
        {(assignments.data ?? []).map((a) => (
          <SheetAction key={a.id} label={a.title} subtitle={a.kind} selected={assignmentId === a.id} onPress={() => { setAssignmentId(a.id); setPickAssignment(false); }} />
        ))}
        {assignments.isLoading ? <Hint>Loading assignments</Hint> : null}
      </Sheet>
    </ScreenScaffold>
  );
}

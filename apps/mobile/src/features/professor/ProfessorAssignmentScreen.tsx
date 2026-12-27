import { useLocalSearchParams, useRouter } from 'expo-router';
import { Copy, Lock, MoreHorizontal, Pencil, Rocket, Trash2, Upload } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Row, ScreenScaffold, Section, SectionHeader, useBreakpoint } from '@/components/ui/layout';
import { Tabs } from '@/components/ui/tabs';
import { Markdownish } from '@/components/ui/markdownish';
import { Button, IconButton } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { AttachmentList } from '@/features/coursework/AttachmentList';
import { StatusBadge } from '@/features/coursework/AssignmentRowItem';
import { AssignmentComposer } from '@/features/professor/AssignmentComposer';
import { SubmissionsList } from '@/features/professor/SubmissionsList';
import { useAssignment, useCloseAssignment, useDeleteAssignment, useDuplicateAssignment, usePublishAssignment } from '@/lib/api/assignments';
import { usePublishGrades, useSubmissions } from '@/lib/api/submissions';
import { KIND_LABEL } from '@/lib/composer';
import { errorMessage } from '@/lib/errors';
import { dateTimeLabel, plural } from '@/lib/format';
import { latePolicyText } from '@/lib/grading';
import { unpublishedCount } from '@/lib/review';
import { useToast } from '@/providers/toast-provider';

type Tab = 'submissions' | 'overview';

/** `/assignment/:id` for professors. `id = new` (with `?course=`) opens the composer. */
export function ProfessorAssignmentScreen() {
  const { id, course } = useLocalSearchParams<{ id: string; course?: string }>();
  const router = useRouter();
  const toast = useToast();
  const isNew = id === 'new';
  const aq = useAssignment(id);
  const subs = useSubmissions(isNew ? undefined : id);
  const publish = usePublishAssignment();
  const close = useCloseAssignment();
  const del = useDeleteAssignment();
  const dup = useDuplicateAssignment();
  const pubGrades = usePublishGrades();
  const { isWide } = useBreakpoint();
  const [tab, setTab] = useState<Tab>('submissions');
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);

  if (isNew) {
    if (!course) return <ScreenScaffold title="New assignment" back><EmptyState title="Pick a course first" message="Open a course and choose New assignment." /></ScreenScaffold>;
    return <AssignmentComposer courseId={course} onDone={(newId) => router.replace({ pathname: '/assignment/[id]', params: { id: newId } })} onCancel={() => (router.canGoBack() ? router.back() : router.replace('/prof/courses'))} />;
  }
  const a = aq.data;
  if (aq.isLoading) {
    return (
      <ScreenScaffold title="Assignment" back>
        <Skeleton height={28} width="70%" />
        <Skeleton height={140} />
      </ScreenScaffold>
    );
  }
  if (aq.isError || !a) {
    return (
      <ScreenScaffold title="Assignment" back>
        {aq.isError ? <ErrorState error={aq.error} onRetry={() => void aq.refetch()} /> : <EmptyState title="Assignment not found" />}
      </ScreenScaffold>
    );
  }
  if (editing) return <AssignmentComposer courseId={a.course_id} assignment={a} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />;

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setMenu(false);
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const unpub = unpublishedCount(subs.data ?? []);
  const publishAll = async () => {
    if (unpub === 0) return toast.show('Every graded submission is already published');
    if (!(await confirm(`Publish ${plural(unpub, 'grade')}?`, 'Students see their score and feedback immediately and are notified.', { confirmLabel: 'Publish all' }))) return;
    void run(async () => {
      const n = await pubGrades.mutateAsync(a.id);
      toast.success(`${plural(n, 'grade')} published`);
    }, 'Done');
  };
  const doDelete = async () => {
    setMenu(false);
    if (!(await confirm('Delete this assignment?', 'This cannot be undone. It only works when nobody has submitted.', { confirmLabel: 'Delete', destructive: true }))) return;
    try {
      await del.mutateAsync(a.id);
      toast.success('Assignment deleted');
      router.back();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const s = a.settings ?? {};
  const submissionsPane = (
    <View style={{ gap: 16 }}>
      {unpub > 0 ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Button label={`Publish ${plural(unpub, 'grade')}`} icon={Upload} variant="secondary" compact onPress={publishAll} loading={pubGrades.isPending} />
        </View>
      ) : null}
      <SubmissionsList assignmentId={a.id} points={a.points} />
    </View>
  );
  const overview = (
    <View style={{ gap: 24 }}>
      <Section title="Instructions" card={false}>
        <Markdownish text={a.instructions || '_No instructions._'} />
        <AttachmentList items={a.attachments} />
      </Section>
      <Section title="Settings">
        <Row title="Late policy" secondary={latePolicyText(a.late_policy, dateTimeLabel)} />
        <Row title="Resubmission" secondary={a.allow_resubmit ? 'Students can unsubmit and resubmit before the deadline' : 'Final once submitted'} />
        {a.kind === 'code' ? <Row title="Code" secondary={`${s.languages?.length ? s.languages.join(', ') : 'any language'} · ${s.time_limit_ms ?? 2000} ms · ${s.memory_mb ?? 256} MB · ${a.visible_tests?.length ?? 0} visible and ${a.hidden_test_count} hidden tests`} /> : null}
        {a.kind === 'file' || a.kind === 'written' ? <Row title="Files" secondary={`Up to ${s.max_files ?? 0} files, ${s.max_mb ?? 25} MB each${s.allowed_ext?.length ? ` (${s.allowed_ext.join(', ')})` : ''}`} /> : null}
        {a.rubric && a.rubric.length ? <Row title="Rubric" secondary={a.rubric.map((r) => `${r.label} (${r.points})`).join(', ')} /> : null}
      </Section>
    </View>
  );
  return (
    <ScreenScaffold
      title={a.title}
      subtitle={`${a.course_code} · ${KIND_LABEL[a.kind]} · ${a.points} pts`}
      back
      width="wide"
      onRefresh={() => {
        void aq.refetch();
        void subs.refetch();
      }}
      refreshing={aq.isRefetching}
      right={<IconButton icon={MoreHorizontal} label="Assignment actions" onPress={() => setMenu(true)} />}>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <StatusBadge status={a.status} />
        <Text variant="meta" color="muted" style={{ flexShrink: 1 }}>
          {[`${a.submitted_count ?? 0}/${a.student_count ?? 0} submitted`, `${a.graded_count ?? 0} graded`, a.due_at ? `Due ${dateTimeLabel(a.due_at)}` : null].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {a.status === 'draft' ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Button label="Publish now" icon={Rocket} compact loading={publish.isPending} onPress={() => run(() => publish.mutateAsync(a.id), 'Published')} />
        </View>
      ) : null}
      {a.status === 'scheduled' ? <Text variant="meta" color="muted">Scheduled to publish {a.publish_at ? dateTimeLabel(a.publish_at) : 'soon'}.</Text> : null}
      {isWide ? (
        <View style={{ flexDirection: 'row', gap: 40, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.5, minWidth: 0, gap: 16 }}>
            <SectionHeader title="Submissions" count={a.submitted_count ?? undefined} />
            {submissionsPane}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>{overview}</View>
        </View>
      ) : (
        <>
          <Tabs<Tab> tabs={[{ key: 'submissions', label: 'Submissions', count: a.submitted_count ?? undefined }, { key: 'overview', label: 'Overview' }]} value={tab} onChange={setTab} />
          {tab === 'submissions' ? submissionsPane : overview}
        </>
      )}
      <Sheet visible={menu} onClose={() => setMenu(false)} title="Assignment">
        <SheetAction label="Edit" icon={Pencil} onPress={() => { setMenu(false); setEditing(true); }} />
        <SheetAction label="Duplicate" icon={Copy} onPress={() => void run(async () => { const nid = await dup.mutateAsync(a); router.replace({ pathname: '/assignment/[id]', params: { id: nid } }); }, 'Copy created as a draft')} />
        {a.status === 'published' ? <SheetAction label="Close to submissions" icon={Lock} onPress={async () => { if (await confirm('Close this assignment?', 'Students can no longer submit or change work.', { confirmLabel: 'Close' })) void run(() => close.mutateAsync(a.id), 'Closed'); else setMenu(false); }} /> : null}
        {a.status === 'draft' || a.status === 'scheduled' ? <SheetAction label="Publish now" icon={Rocket} onPress={() => void run(() => publish.mutateAsync(a.id), 'Published')} /> : null}
        <SheetAction label="Delete" icon={Trash2} danger subtitle={(a.submitted_count ?? 0) > 0 ? 'Not possible after students submitted' : undefined} onPress={doDelete} />
      </Sheet>
    </ScreenScaffold>
  );
}

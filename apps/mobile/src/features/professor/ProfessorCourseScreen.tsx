import { useLocalSearchParams } from 'expo-router';
import { Archive, ArchiveRestore, Pencil } from 'lucide-react-native';
import { useState } from 'react';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '@/components/ui/feedback';
import { Badge, IconButton } from '@/components/ui/primitives';
import { ScreenScaffold } from '@/components/ui/layout';
import { CourseDoubtsTab } from '@/features/coursework/CourseDoubtsTab';
import { TabStrip } from '@/features/coursework/TabStrip';
import { AssignmentsTab } from '@/features/professor/AssignmentsTab';
import { CourseFormSheet } from '@/features/professor/CourseFormSheet';
import { GradebookTab } from '@/features/professor/GradebookTab';
import { HealthTab } from '@/features/professor/HealthTab';
import { MembersTab } from '@/features/professor/MembersTab';
import { RosterTab } from '@/features/professor/RosterTab';
import { StreamTab } from '@/features/professor/StreamTab';
import { useArchiveCourse, useCourseFull } from '@/lib/api/posts';
import { errorMessage } from '@/lib/errors';
import { useToast } from '@/providers/toast-provider';

type Tab = 'stream' | 'assignments' | 'roster' | 'members' | 'gradebook' | 'health' | 'doubts';

/** Professor course page: stream, assignments, roster (genuine students), members, gradebook, class health, doubts. */
export function ProfessorCourseScreen() {
  const { id } = useLocalSearchParams<{ id: string; tab?: string }>();
  const toast = useToast();
  const q = useCourseFull(id);
  const archive = useArchiveCourse();
  const [tab, setTab] = useState<Tab>('stream');
  const [edit, setEdit] = useState(false);
  const c = q.data;
  if (q.isLoading) {
    return (
      <ScreenScaffold title="Course" back>
        <Skeleton height={28} width="60%" />
        <SkeletonRows />
      </ScreenScaffold>
    );
  }
  if (q.isError || !c) {
    return (
      <ScreenScaffold title="Course" back>
        {q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : <EmptyState title="Course not found" />}
      </ScreenScaffold>
    );
  }
  const toggleArchive = async () => {
    const next = !c.archived;
    if (next && !(await confirm('Archive this course?', 'It moves out of the active list and becomes read-only.', { confirmLabel: 'Archive' }))) return;
    try {
      await archive.mutateAsync({ id: c.id, archived: next });
      toast.success(next ? 'Course archived' : 'Course restored');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <ScreenScaffold
      title={c.title}
      subtitle={`${c.code}${c.term ? ` · ${c.term}` : ''} · ${c.student_count} students`}
      back
      width="wide"
      onRefresh={() => void q.refetch()}
      refreshing={q.isRefetching}
      right={
        <>
          {c.archived ? <Badge label="Archived" /> : null}
          <IconButton icon={Pencil} label="Edit course" onPress={() => setEdit(true)} />
          <IconButton icon={c.archived ? ArchiveRestore : Archive} label={c.archived ? 'Restore course' : 'Archive course'} onPress={toggleArchive} />
        </>
      }>
      <TabStrip<Tab>
        tabs={[
          { value: 'stream', label: 'Stream' },
          { value: 'assignments', label: 'Assignments' },
          { value: 'roster', label: 'Roster' },
          { value: 'members', label: 'Members' },
          { value: 'gradebook', label: 'Gradebook' },
          { value: 'health', label: 'Class health' },
          { value: 'doubts', label: 'Doubts' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'stream' ? <StreamTab courseId={c.id} archived={c.archived} /> : null}
      {tab === 'assignments' ? <AssignmentsTab courseId={c.id} archived={c.archived} /> : null}
      {tab === 'roster' ? <RosterTab course={c} /> : null}
      {tab === 'members' ? <MembersTab courseId={c.id} /> : null}
      {tab === 'gradebook' ? <GradebookTab courseId={c.id} code={c.code} /> : null}
      {tab === 'health' ? <HealthTab courseId={c.id} /> : null}
      {tab === 'doubts' ? <CourseDoubtsTab courseId={c.id} canAsk={false} /> : null}
      <CourseFormSheet visible={edit} onClose={() => setEdit(false)} course={c} />
    </ScreenScaffold>
  );
}

import { useLocalSearchParams } from 'expo-router';
import { Archive, ArchiveRestore, Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '@/components/ui/feedback';
import { IconButton } from '@/components/ui/primitives';
import { CourseBanner } from '@/components/ui/course';
import { Tabs } from '@/components/ui/tabs';
import { plural } from '@/lib/format';
import { ScreenScaffold } from '@/components/ui/layout';
import { CourseDoubtsTab } from '@/features/coursework/CourseDoubtsTab';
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
      title={c.code}
      back
      width="wide"
      onRefresh={() => void q.refetch()}
      refreshing={q.isRefetching}
      right={
        <>
          <IconButton icon={Pencil} label="Edit course" onPress={() => setEdit(true)} />
          <IconButton icon={c.archived ? ArchiveRestore : Archive} label={c.archived ? 'Restore course' : 'Archive course'} onPress={toggleArchive} />
        </>
      }>
      <View style={{ gap: 8 }}>
        <CourseBanner title={c.title} term={[c.term, plural(c.student_count, 'student'), c.archived ? 'Archived' : null].filter(Boolean).join('  ·  ')} color={c.color ?? c.id} />
        <Tabs<Tab>
          tabs={[
            { key: 'stream', label: 'Stream' },
            { key: 'assignments', label: 'Assignments' },
            { key: 'roster', label: 'Roster' },
            { key: 'members', label: 'People' },
            { key: 'gradebook', label: 'Gradebook' },
            { key: 'health', label: 'Class health' },
            { key: 'doubts', label: 'Doubts' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === 'stream' ? <StreamTab courseId={c.id} archived={c.archived} /> : null}
      {tab === 'assignments' ? <AssignmentsTab courseId={c.id} archived={c.archived} color={c.color ?? c.id} /> : null}
      {tab === 'roster' ? <RosterTab course={c} /> : null}
      {tab === 'members' ? <MembersTab courseId={c.id} /> : null}
      {tab === 'gradebook' ? <GradebookTab courseId={c.id} code={c.code} /> : null}
      {tab === 'health' ? <HealthTab courseId={c.id} /> : null}
      {tab === 'doubts' ? <CourseDoubtsTab courseId={c.id} canAsk={false} /> : null}
      <CourseFormSheet visible={edit} onClose={() => setEdit(false)} course={c} />
    </ScreenScaffold>
  );
}

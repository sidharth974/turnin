import { useLocalSearchParams, useRouter } from 'expo-router';
import { LogOut, Megaphone } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, ErrorState, QueryBoundary, Skeleton, SkeletonRows } from '@/components/ui/feedback';
import { FadeRise } from '@/components/ui/motion';
import { Row, ScreenScaffold, Section } from '@/components/ui/layout';
import { Tabs } from '@/components/ui/tabs';
import { IconButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { CourseMeta } from '@/features/coursework/CourseMeta';
import { StudentAssignmentRow } from '@/features/coursework/AssignmentRowItem';
import { CourseDoubtsTab } from '@/features/coursework/CourseDoubtsTab';
import { PostList } from '@/features/coursework/PostCard';
import { groupDue } from '@/lib/agenda';
import { useAssignments } from '@/lib/api/assignments';
import { useCourseFull, useLeaveCourse, useMembers, usePosts } from '@/lib/api/posts';
import { errorMessage } from '@/lib/errors';
import { useToast } from '@/providers/toast-provider';

type Tab = 'stream' | 'assignments' | 'doubts' | 'members';

/** Student course page: stream (announcements, notes, schedule), assignments, doubts, classmates. */
export function StudentCourseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('stream');
  const cq = useCourseFull(id);
  const posts = usePosts(id);
  const assignments = useAssignments(id);
  const members = useMembers(id);
  const leave = useLeaveCourse();
  const c = cq.data;

  if (cq.isLoading) {
    return (
      <ScreenScaffold title="Course" back>
        <Skeleton height={28} width="60%" />
        <SkeletonRows />
      </ScreenScaffold>
    );
  }
  if (cq.isError || !c) {
    return (
      <ScreenScaffold title="Course" back>
        {cq.isError ? <ErrorState error={cq.error} onRetry={() => void cq.refetch()} /> : <EmptyState title="Course not found" message="You may have left this course." />}
      </ScreenScaffold>
    );
  }
  const doLeave = async () => {
    if (!(await confirm(`Leave ${c.code}?`, 'You lose access to its assignments and materials. Your professor can add you back.', { confirmLabel: 'Leave course', destructive: true }))) return;
    try {
      await leave.mutateAsync(c.id);
      toast.success('You left the course');
      router.replace('/student/courses');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const refresh = () => {
    void posts.refetch();
    void assignments.refetch();
    void members.refetch();
  };
  return (
    <ScreenScaffold title={c.title} back width="reading" gap={40} onRefresh={refresh} refreshing={posts.isRefetching || assignments.isRefetching} right={<IconButton icon={LogOut} label="Leave course" onPress={doLeave} />}>
      <View style={{ gap: 12 }}>
        <CourseMeta color={c.color ?? c.id} parts={[c.code, c.term, c.owner_name]} />
        <Tabs<Tab>
          tabs={[
            { key: 'stream', label: 'Stream' },
            { key: 'assignments', label: 'Assignments', count: assignments.data?.length },
            { key: 'doubts', label: 'Doubts' },
            { key: 'members', label: 'People' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      <FadeRise key={tab}>
      {tab === 'stream' ? (
        <QueryBoundary q={posts} skeleton={<SkeletonRows />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={Megaphone} title="Nothing posted yet" message="Announcements, notes and the class schedule from your professor appear here." />}>
          {(rows) => (
            <View style={{ gap: 8 }}>
              {c.description ? (
                <Text variant="body" color="text2">
                  {c.description}
                </Text>
              ) : null}
              <PostList posts={rows} />
            </View>
          )}
        </QueryBoundary>
      ) : null}
      {tab === 'assignments' ? (
        <QueryBoundary q={assignments} skeleton={<SkeletonRows />} isEmpty={(d) => d.length === 0} empty={<EmptyState title="No assignments yet" message="When your professor publishes one, it shows up here and in your agenda." />}>
          {(rows) => (
            <View style={{ gap: 24 }}>
              {groupDue(rows, (a) => a.due_at).map((g) => (
                <Section key={g.bucket} title={g.label} count={g.items.length}>
                  {g.items.map((a) => (
                    <StudentAssignmentRow key={a.id} a={a} showCourse={false} color={c.color ?? c.id} />
                  ))}
                </Section>
              ))}
            </View>
          )}
        </QueryBoundary>
      ) : null}
      {tab === 'doubts' ? <CourseDoubtsTab courseId={c.id} canAsk /> : null}
      {tab === 'members' ? (
        <QueryBoundary q={members} skeleton={<SkeletonRows />} isEmpty={(d) => d.length === 0} empty={<EmptyState title="No members" />}>
          {(rows) => (
            <Section>
              {rows.map((m) => (
                <Row key={m.user_id} avatar={{ name: m.full_name, code: m.avatar_code }} title={m.full_name} secondary={m.role === 'professor' ? 'Professor' : m.role === 'ta' ? 'Teaching assistant' : 'Student'} />
              ))}
            </Section>
          )}
        </QueryBoundary>
      ) : null}
      </FadeRise>
    </ScreenScaffold>
  );
}

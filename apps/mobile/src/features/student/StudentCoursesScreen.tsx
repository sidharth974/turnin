import { useRouter } from 'expo-router';
import { BookOpen, Plus } from 'lucide-react-native';
import { useState } from 'react';

import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { FadeRise } from '@/components/ui/motion';
import { ListGroup, Row, ScreenScaffold } from '@/components/ui/layout';
import { Button, IconButton } from '@/components/ui/primitives';
import { JoinCourseSheet } from '@/features/student/JoinCourseSheet';
import { useCourseProgress } from '@/lib/api/grading';
import { useCourseList } from '@/lib/api/posts';
import { percent, plural } from '@/lib/format';

/** Courses the student belongs to: one flat row each, course colour tile, progress as the trailing value. */
export function StudentCoursesScreen() {
  const router = useRouter();
  const q = useCourseList();
  const prog = useCourseProgress();
  const [join, setJoin] = useState(false);
  return (
    <ScreenScaffold title="Courses" tabRoot onRefresh={() => void q.refetch()} refreshing={q.isRefetching} right={<IconButton icon={Plus} label="Join a course with a code" onPress={() => setJoin(true)} />}>
      <QueryBoundary
        q={q}
        skeleton={<SkeletonRows count={4} />}
        isEmpty={(d) => d.length === 0}
        empty={
          <EmptyState
            icon={BookOpen}
            title="No courses yet"
            message="Your professor adds students by email or phone number. Sign in with the email or phone they have, and your courses appear here automatically. Got a join code? Use it below."
            action={<Button label="Enter a join code" variant="secondary" onPress={() => setJoin(true)} />}
          />
        }>
        {(courses) => (
          <ListGroup>
            {courses.map((c, i) => {
              const p = prog.data?.find((x) => x.course_id === c.id);
              return (
                <FadeRise key={c.id} index={i}>
                  <Row
                    color={c.color ?? c.id}
                    title={c.title}
                    secondary={`${c.code}${c.term ? ` · ${c.term}` : ''} · ${c.owner_name} · ${plural(c.open_assignments, 'open assignment')}`}
                    value={p ? percent(p.progress) : undefined}
                    onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })}
                  />
                </FadeRise>
              );
            })}
          </ListGroup>
        )}
      </QueryBoundary>
      <JoinCourseSheet visible={join} onClose={() => setJoin(false)} />
    </ScreenScaffold>
  );
}

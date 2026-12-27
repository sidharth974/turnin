import { useRouter } from 'expo-router';
import { BookOpen, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { FadeRise } from '@/components/ui/motion';
import { ScreenScaffold, useBreakpoint } from '@/components/ui/layout';
import { Button, Card, IconButton } from '@/components/ui/primitives';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Text } from '@/components/ui/text';
import { JoinCourseSheet } from '@/features/student/JoinCourseSheet';
import { courseColor } from '@/lib/agenda';
import { useCourseProgress } from '@/lib/api/grading';
import { useCourseList } from '@/lib/api/posts';
import { plural } from '@/lib/format';

/** Courses the student belongs to, with progress rings. */
export function StudentCoursesScreen() {
  const router = useRouter();
  const { isWide } = useBreakpoint();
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
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {courses.map((c, i) => {
              const p = prog.data?.find((x) => x.course_id === c.id);
              return (
                <FadeRise key={c.id} index={i} style={{ width: isWide ? '48.8%' : '100%' }}>
                  <Card onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })} accessibilityLabel={`${c.code} ${c.title}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderLeftWidth: 5, borderLeftColor: courseColor(c.color, c.code) }}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text size={12.5} weight="semibold" color="muted">
                        {c.code}
                        {c.term ? ` · ${c.term}` : ''}
                      </Text>
                      <Text size={17} weight="semibold" numberOfLines={2}>
                        {c.title}
                      </Text>
                      <Text variant="meta" color="muted" numberOfLines={1}>
                        {c.owner_name} · {plural(c.open_assignments, 'open assignment')}
                      </Text>
                    </View>
                    <ProgressRing progress={p?.progress ?? 0} size={52} stroke={6} label={`${c.code} progress`} />
                  </Card>
                </FadeRise>
              );
            })}
          </View>
        )}
      </QueryBoundary>
      <JoinCourseSheet visible={join} onClose={() => setJoin(false)} />
    </ScreenScaffold>
  );
}

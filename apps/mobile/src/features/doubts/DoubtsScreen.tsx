import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ScreenScaffold } from '@/components/ui/layout';
import { Chip } from '@/components/ui/primitives';
import { DoubtBoard } from '@/features/doubts/DoubtBoard';
import { useCourses } from '@/lib/api/courses';
import { useDoubts } from '@/lib/api/doubts';
import { useProfile } from '@/providers/profile-provider';

/**
 * `/doubts` (optional query `course`, `assignment`): the doubt board across all of the viewer's courses, narrowed with
 * course chips. Students see public doubts plus their own; professors get the inbox (unanswered first, SLA order).
 */
export function DoubtsScreen() {
  const { me } = useProfile();
  const params = useLocalSearchParams<{ course?: string; assignment?: string }>();
  const staff = me?.role !== 'student';
  const courses = useCourses();
  const [courseId, setCourseId] = useState<string | null>(params.course ?? null);
  const q = useDoubts({ courseId });
  const list = courses.data ?? [];

  return (
    <ScreenScaffold title={staff ? 'Doubt inbox' : 'Doubts'} subtitle={staff ? 'Questions from your students' : 'Ask your professor, learn from classmates'} back width="reading" onRefresh={() => void q.refetch()} refreshing={q.isRefetching && !q.isLoading}>
      {list.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityLabel="Courses">
          <Chip label="All courses" selected={courseId === null} onPress={() => setCourseId(null)} />
          {list.map((c) => (
            <Chip key={c.id} label={c.code} selected={courseId === c.id} onPress={() => setCourseId(c.id)} />
          ))}
        </ScrollView>
      ) : null}
      <View>
        <DoubtBoard key={courseId ?? 'all'} q={q} courseId={courseId} assignmentId={courseId && courseId === params.course ? (params.assignment ?? null) : null} staff={staff} />
      </View>
    </ScreenScaffold>
  );
}

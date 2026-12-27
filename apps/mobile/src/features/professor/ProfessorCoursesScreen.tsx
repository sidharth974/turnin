import { useRouter } from 'expo-router';
import { Archive, BookOpen, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { Segmented } from '@/components/ui/forms';
import { FadeRise } from '@/components/ui/motion';
import { ScreenScaffold, useBreakpoint } from '@/components/ui/layout';
import { Badge, Button, Card, IconButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { CourseFormSheet } from '@/features/professor/CourseFormSheet';
import { courseColor } from '@/lib/agenda';
import { useCourseList } from '@/lib/api/posts';
import { plural } from '@/lib/format';

/** Professor course list with create. */
export function ProfessorCoursesScreen() {
  const router = useRouter();
  const { isWide } = useBreakpoint();
  const [archived, setArchived] = useState<'active' | 'all'>('active');
  const q = useCourseList({ includeArchived: archived === 'all' });
  const [form, setForm] = useState(false);
  return (
    <ScreenScaffold title="Courses" tabRoot onRefresh={() => void q.refetch()} refreshing={q.isRefetching} right={<IconButton icon={Plus} label="New course" onPress={() => setForm(true)} />}>
      <Segmented accessibilityLabel="Show" options={[{ value: 'active', label: 'Active' }, { value: 'all', label: 'Include archived' }]} value={archived} onChange={setArchived} />
      <QueryBoundary
        q={q}
        skeleton={<SkeletonRows />}
        isEmpty={(d) => d.length === 0}
        empty={<EmptyState icon={BookOpen} title="Create your first course" message="Add the course, then build your roster: paste or import your students' roll numbers with emails or phone numbers and they are added the moment they sign in." action={<Button label="New course" icon={Plus} onPress={() => setForm(true)} />} />}>
        {(rows) => (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {rows.map((c, i) => (
              <FadeRise key={c.id} index={i} style={{ width: isWide ? '48.8%' : '100%' }}>
                <Card onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })} accessibilityLabel={`${c.code} ${c.title}`} style={{ gap: 6, borderLeftWidth: 5, borderLeftColor: courseColor(c.color, c.code) }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text size={12.5} weight="semibold" color="muted" style={{ flex: 1 }}>
                      {c.code}
                      {c.term ? ` · ${c.term}` : ''}
                    </Text>
                    {c.archived ? <Badge label="Archived" icon={Archive} /> : null}
                  </View>
                  <Text size={17} weight="semibold" numberOfLines={2}>
                    {c.title}
                  </Text>
                  <Text variant="meta" color="muted">
                    {plural(c.student_count, 'student')} · {plural(c.open_assignments, 'open assignment')}
                  </Text>
                </Card>
              </FadeRise>
            ))}
          </View>
        )}
      </QueryBoundary>
      <CourseFormSheet visible={form} onClose={() => setForm(false)} onSaved={(id) => router.push({ pathname: '/course/[id]', params: { id } })} />
    </ScreenScaffold>
  );
}

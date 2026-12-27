import { useRouter } from 'expo-router';
import { BookOpen, Plus } from 'lucide-react-native';
import { useState } from 'react';

import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { DrawerSection } from '@/components/ui/drawer';
import { ToggleRow } from '@/components/ui/panel';
import { FadeRise } from '@/components/ui/motion';
import { ListGroup, Row, ScreenScaffold } from '@/components/ui/layout';
import { Button, IconButton } from '@/components/ui/primitives';
import { CourseFormSheet } from '@/features/professor/CourseFormSheet';
import { useCourseList } from '@/lib/api/posts';
import { plural } from '@/lib/format';

/** Professor course list with create. */
export function ProfessorCoursesScreen() {
  const router = useRouter();
  const [archived, setArchived] = useState<'active' | 'all'>('active');
  const q = useCourseList({ includeArchived: archived === 'all' });
  const [form, setForm] = useState(false);
  return (
    <ScreenScaffold title="Courses" width="reading" panel={{ title: 'Filters', badge: archived === 'all', children: <DrawerSection first><ToggleRow label="Show archived" subtitle="Include read-only past courses" value={archived === 'all'} onValueChange={(v) => setArchived(v ? 'all' : 'active')} /></DrawerSection> }} gap={40} onRefresh={() => void q.refetch()} refreshing={q.isRefetching} right={<IconButton icon={Plus} label="New course" onPress={() => setForm(true)} />}>
      <QueryBoundary
        q={q}
        skeleton={<SkeletonRows />}
        isEmpty={(d) => d.length === 0}
        empty={<EmptyState icon={BookOpen} title="Create your first course" message="Add the course, then build your roster: paste or import your students' roll numbers with emails or phone numbers and they are added the moment they sign in." action={<Button label="New course" icon={Plus} onPress={() => setForm(true)} />} />}>
        {(rows) => (
          <ListGroup>
            {rows.map((c, i) => (
              <FadeRise key={c.id} index={i}>
                <Row
                  color={c.color ?? c.id}
                  title={c.title}
                  secondary={`${c.code}${c.term ? ` · ${c.term}` : ''} · ${plural(c.student_count, 'student')} · ${plural(c.open_assignments, 'open assignment')}${c.archived ? ' · Archived' : ''}`}
                  onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })}
                />
              </FadeRise>
            ))}
          </ListGroup>
        )}
      </QueryBoundary>
      <CourseFormSheet visible={form} onClose={() => setForm(false)} onSaved={(id) => router.push({ pathname: '/course/[id]', params: { id } })} />
    </ScreenScaffold>
  );
}

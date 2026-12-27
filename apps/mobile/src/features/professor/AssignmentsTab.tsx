import { useRouter } from 'expo-router';
import { ClipboardList, Plus } from 'lucide-react-native';
import { View } from 'react-native';

import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { Row, Section } from '@/components/ui/layout';
import { Button } from '@/components/ui/primitives';
import { KIND_ICON, StatusBadge } from '@/features/coursework/AssignmentRowItem';
import { useAssignments } from '@/lib/api/assignments';
import { KIND_LABEL } from '@/lib/composer';
import { dateTimeLabel } from '@/lib/format';

/** Assignments of a course with submitted / graded counts. */
export function AssignmentsTab({ courseId, archived, color }: { courseId: string; archived: boolean; color?: string | null }) {
  const router = useRouter();
  const q = useAssignments(courseId);
  const create = () => router.push({ pathname: '/assignment/[id]', params: { id: 'new', course: courseId } });
  return (
    <View style={{ gap: 16 }}>
      {!archived ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Button label="New assignment" icon={Plus} compact onPress={create} />
        </View>
      ) : null}
      <QueryBoundary q={q} skeleton={<SkeletonRows />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={ClipboardList} title="No assignments yet" message="Create written, file, code or quiz assignments. Save as draft, schedule, or publish right away." />}>
        {(rows) => (
          <Section>
            {rows.map((a) => (
              <Row
                key={a.id}
                icon={KIND_ICON[a.kind]}
                color={color ?? courseId}
                title={a.title}
                secondary={`${KIND_LABEL[a.kind]} · ${a.due_at ? dateTimeLabel(a.due_at) : 'no deadline'} · ${a.submitted_count ?? 0}/${a.student_count ?? 0} in${a.graded_count ? ` · ${a.graded_count} graded` : ''}`}
                trailing={<StatusBadge status={a.status} />}
                onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })}
              />
            ))}
          </Section>
        )}
      </QueryBoundary>
    </View>
  );
}

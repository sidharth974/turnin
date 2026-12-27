import { useRouter } from 'expo-router';
import { Code2, FileUp, ListChecks, PenLine } from 'lucide-react-native';

import { Row } from '@/components/ui/layout';
import { Text } from '@/components/ui/text';
import { QuietStatus, QuietText } from '@/features/coursework/QuietStatus';
import type { AssignmentRow } from '@/lib/api/assignments';
import { KIND_LABEL } from '@/lib/composer';
import { dueLabel, formatScore } from '@/lib/format';

export const KIND_ICON = { written: PenLine, file: FileUp, code: Code2, quiz: ListChecks } as const;

/**
 * Student assignment row: muted kind icon as the leading mark, title, one secondary line (course, kind, due), one
 * trailing status pill. The due time lives only in the secondary line.
 */
export function StudentAssignmentRow({ a, showCourse = true, color }: { a: AssignmentRow; showCourse?: boolean; color?: string | null }) {
  const router = useRouter();
  const open = a.my_status === 'missing' || a.my_status === 'draft' || a.my_status === 'returned';
  const parts = [showCourse ? a.course_code : null, KIND_LABEL[a.kind], open && a.due_at ? dueLabel(a.due_at) : a.points ? `${a.points} pts` : null].filter(Boolean);
  return (
    <Row
      color={color ?? a.course_id}
      title={a.title}
      secondary={parts.join(' · ')}
      trailing={a.my_status === 'graded' && a.my_score != null ? <QuietText label={formatScore(a.my_score, a.points)} /> : <QuietStatus status={a.my_status} />}
      onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })}
    />
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <QuietText label={status === 'draft' ? 'Draft' : status === 'scheduled' ? 'Scheduled' : status === 'closed' ? 'Closed' : 'Published'} tone={status === 'draft' ? 'warn' : 'muted'} />;
}

export function MutedLine({ children }: { children: string }) {
  return (
    <Text variant="meta" color="muted">
      {children}
    </Text>
  );
}

import { useRouter } from 'expo-router';
import { Code2, FileUp, ListChecks, PenLine } from 'lucide-react-native';
import { View } from 'react-native';

import { Row } from '@/components/ui/layout';
import { CountdownLabel } from '@/components/ui/countdown-label';
import { Badge } from '@/components/ui/primitives';
import { StatusPill } from '@/components/ui/status-pill';
import { Text } from '@/components/ui/text';
import type { AssignmentRow } from '@/lib/api/assignments';
import { courseColor } from '@/lib/agenda';
import { KIND_LABEL } from '@/lib/composer';
import { formatScore } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';

export const KIND_ICON = { written: PenLine, file: FileUp, code: Code2, quiz: ListChecks } as const;

/** Student assignment row: kind icon, title, course + countdown, one status pill. */
export function StudentAssignmentRow({ a, showCourse = true, color }: { a: AssignmentRow; showCourse?: boolean; color?: string | null }) {
  const router = useRouter();
  const { colors } = useTheme();
  const open = a.my_status !== 'graded' && a.my_status !== 'submitted' && a.my_status !== 'late' && a.my_status !== 'excused';
  return (
    <Row
      leading={
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ position: 'absolute', top: 2, right: 2, width: 9, height: 9, borderRadius: 5, backgroundColor: courseColor(color, a.course_code) }} />
          {(() => {
            const I = KIND_ICON[a.kind];
            return <I size={19} color={colors.text2} strokeWidth={1.8} />;
          })()}
        </View>
      }
      title={a.title}
      secondary={`${showCourse ? `${a.course_code} · ` : ''}${KIND_LABEL[a.kind]}${a.points ? ` · ${a.points} pts` : ''}`}
      trailing={
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <StatusPill status={a.my_status} compact label={a.my_status === 'graded' && a.my_score != null ? formatScore(a.my_score, a.points) : undefined} />
          {open && a.due_at ? <CountdownLabel iso={a.due_at} size={12} /> : null}
        </View>
      }
      onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })}
    />
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone = status === 'published' ? 'ok' : status === 'scheduled' ? 'accent' : status === 'closed' ? 'neutral' : 'warn';
  return <Badge label={status === 'draft' ? 'Draft' : status === 'scheduled' ? 'Scheduled' : status === 'closed' ? 'Closed' : 'Published'} tone={tone} />;
}

export function MutedLine({ children }: { children: string }) {
  return (
    <Text variant="meta" color="muted">
      {children}
    </Text>
  );
}

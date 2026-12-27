import { Download } from 'lucide-react-native';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { Button, HAIRLINE } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useAssignments } from '@/lib/api/assignments';
import { useGradeBook } from '@/lib/api/grading';
import { buildGradebookCsv, pivotGradeBook } from '@/lib/gradebook';
import { formatScore } from '@/lib/format';
import { saveTextFile } from '@/lib/share';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';

/** Students x assignments matrix with CSV export (download on web, share sheet on native). */
export function GradebookTab({ courseId, code }: { courseId: string; code: string }) {
  const { colors } = useTheme();
  const toast = useToast();
  const book = useGradeBook(courseId);
  const as = useAssignments(courseId);
  const cols = useMemo(() => (as.data ?? []).filter((a) => a.status === 'published' || a.status === 'closed').map((a) => ({ id: a.id, title: a.title, points: a.points })), [as.data]);
  const students = useMemo(() => pivotGradeBook(book.data ?? [], cols), [book.data, cols]);
  const exportCsv = async () => {
    const r = await saveTextFile(`${code}-gradebook.csv`, buildGradebookCsv(cols, students));
    if (r === 'failed') toast.error('Could not export the gradebook.');
    else toast.success(r === 'downloaded' ? 'Gradebook downloaded' : 'Gradebook ready to share');
  };
  const W = 112;
  return (
    <View style={{ gap: 16 }}>
      <QueryBoundary q={book} skeleton={<SkeletonRows />} isEmpty={() => cols.length === 0 || students.length === 0} empty={<EmptyState title="No grades yet" message="Once assignments are published and students are in, the gradebook fills in here." />}>
        {() => (
          <>
            <View style={{ alignItems: 'flex-start' }}>
              <Button label="Export CSV" icon={Download} variant="secondary" compact onPress={exportCsv} />
            </View>
            <View style={{ borderTopWidth: HAIRLINE, borderTopColor: colors.border }}>
              <ScrollView horizontal showsHorizontalScrollIndicator>
                <View>
                  <View style={{ flexDirection: 'row', borderBottomWidth: HAIRLINE, borderBottomColor: colors.border }}>
                    <Text size={12} weight="medium" color="muted" style={{ width: 180, padding: 10 }}>
                      Student
                    </Text>
                    {cols.map((c) => (
                      <Text key={c.id} size={12} lineHeight={16} weight="medium" color="muted" numberOfLines={2} style={{ width: W, padding: 10, height: 52, overflow: 'hidden' }}>
                        {c.title}
                      </Text>
                    ))}
                    <Text size={12} weight="medium" color="muted" style={{ width: W, padding: 10 }}>
                      Total
                    </Text>
                  </View>
                  {students.map((s) => (
                    <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: HAIRLINE, borderBottomColor: colors.border }}>
                      <View style={{ width: 180, padding: 10 }}>
                        <Text size={13.5} weight="medium" numberOfLines={1}>
                          {s.name}
                        </Text>
                        <Text variant="caption" color="muted">
                          {s.roll_no ?? ''}
                        </Text>
                      </View>
                      {cols.map((c) => {
                        const cell = s.cells[c.id];
                        const graded = cell && cell.score != null && cell.status === 'graded';
                        const label = !cell ? '-' : cell.status === 'excused' ? 'Excused' : graded ? formatScore(cell.score, cell.points) : cell.status === 'missing' ? 'Missing' : cell.status === 'draft' ? 'Draft' : 'To grade';
                        return (
                          <Text key={c.id} size={13} weight={graded ? 'medium' : 'regular'} color={cell?.status === 'missing' ? 'danger' : graded ? 'text' : 'muted'} style={{ width: W, padding: 10 }} accessibilityLabel={`${s.name}, ${c.title}: ${label}`}>
                            {label}
                            {cell?.is_late ? ' (late)' : ''}
                          </Text>
                        );
                      })}
                      <Text size={13} weight="medium" style={{ width: W, padding: 10 }}>
                        {s.pct != null ? `${s.pct}%` : '-'}
                      </Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          </>
        )}
      </QueryBoundary>
    </View>
  );
}

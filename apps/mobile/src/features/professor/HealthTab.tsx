
import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { Row, Section } from '@/components/ui/layout';
import { QuietText } from '@/features/coursework/QuietStatus';
import { useClassHealth } from '@/lib/api/grading';
import { relativeTime } from '@/lib/format';

/** Class health: who is missing work or slipping, at-risk students first. */
export function HealthTab({ courseId }: { courseId: string }) {
  const q = useClassHealth(courseId);
  return (
    <QueryBoundary q={q} skeleton={<SkeletonRows />} isEmpty={(d) => d.length === 0} empty={<EmptyState title="No students yet" message="Class health appears once students join and assignments are published." />}>
      {(rows) => (
        <>
          <Section title={`${rows.filter((r) => r.at_risk).length} of ${rows.length} students at risk`}>
            {rows.map((r) => (
              <Row
                key={r.student_id}
                avatar={{ name: r.student_name }}
                title={r.student_name}
                secondary={`${r.submitted} in · ${r.missing} missing · ${r.late} late${r.avg_score_pct != null ? ` · avg ${Math.round(r.avg_score_pct)}%` : ''}${r.last_active_at ? ` · active ${relativeTime(r.last_active_at)}` : ''}`}
                trailing={r.at_risk ? <QuietText label="At risk" tone="danger" dot /> : undefined}
              />
            ))}
          </Section>
        </>
      )}
    </QueryBoundary>
  );
}

import { Clock } from 'lucide-react-native';
import { View } from 'react-native';

import { Markdownish } from '@/components/ui/markdownish';
import { Badge, Card } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import type { RegradeContext, RegradeRow } from '@/lib/api/regrades';
import { dateTimeLabel, formatScore } from '@/lib/format';
import { regradeOutcome, REGRADE_STATUS_LABEL, rubricBreakdown, windowState, type RegradeStatus } from '@/lib/regrades';
import { useNow } from '@/lib/use-now';

const TONE: Record<RegradeStatus, 'warn' | 'ok' | 'danger' | 'neutral'> = { open: 'warn', accepted: 'ok', rejected: 'danger', withdrawn: 'neutral' };

export function RegradeStatusBadge({ status }: { status: RegradeStatus }) {
  return <Badge label={REGRADE_STATUS_LABEL[status]} tone={TONE[status]} />;
}

/** Live "Window closes in 3d" badge (or closed). */
export function WindowBadge({ endsAt }: { endsAt: string | null | undefined }) {
  const now = useNow();
  const w = windowState(endsAt, now);
  if (w.state === 'none') return null;
  return <Badge label={w.label} tone={w.state === 'closed' ? 'danger' : w.state === 'closing' ? 'warn' : 'neutral'} icon={Clock} />;
}

/** What was graded: score, feedback and the rubric breakdown. Shared by the student form and the professor decision view. */
export function GradeContextCard({ ctx }: { ctx: RegradeContext }) {
  const { submission: s, assignment: a } = ctx;
  const lines = rubricBreakdown(a?.rubric, s.rubric_scores);
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <Text size={12} weight="semibold" color="muted" style={{ textTransform: 'uppercase', letterSpacing: 0.9 }}>
          {[a?.course_code, 'Graded work'].filter(Boolean).join(' · ')}
        </Text>
        <Text variant="section" accessibilityRole="header">
          {a?.title ?? 'Assignment'}
        </Text>
        {s.student_name ? (
          <Text variant="meta" color="muted">
            {s.student_name}
            {s.roll_no ? ` · Roll ${s.roll_no}` : ''}
          </Text>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text size={34} weight="bold" accessibilityLabel={`Score ${formatScore(s.score, a?.points)}`}>
          {formatScore(s.score, a?.points)}
        </Text>
        {s.grade_published_at ? (
          <Text variant="caption" color="muted">
            published {dateTimeLabel(s.grade_published_at)}
          </Text>
        ) : null}
      </View>
      {lines.length > 0 ? (
        <View style={{ gap: 6 }}>
          {lines.map((l) => (
            <View key={l.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Text size={14} color="text2" style={{ flex: 1 }}>
                {l.label}
              </Text>
              <Text size={14} weight="semibold">
                {l.got == null ? '-' : l.got}/{l.max}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {s.feedback ? (
        <View style={{ gap: 4 }}>
          <Text size={13} weight="semibold" color="text2">
            Feedback
          </Text>
          <Markdownish text={s.feedback} />
        </View>
      ) : null}
    </Card>
  );
}

/** One request with its reason, outcome and the professor's written response. */
export function RegradeEntry({ r, showStudent }: { r: RegradeRow; showStudent?: boolean }) {
  return (
    <Card style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text size={13} weight="semibold">
            {showStudent && r.student_name ? `${r.student_name} · ` : ''}
            Requested {dateTimeLabel(r.created_at)}
          </Text>
          <Text variant="caption" color="muted">
            {regradeOutcome(r)}
          </Text>
        </View>
        <RegradeStatusBadge status={r.status} />
      </View>
      <Text size={13} weight="semibold" color="text2">
        Reason
      </Text>
      <Markdownish text={r.reason} />
      {r.response ? (
        <View style={{ gap: 4 }}>
          <Text size={13} weight="semibold" color="text2">
            Professor&apos;s response{r.decided_at ? ` · ${dateTimeLabel(r.decided_at)}` : ''}
          </Text>
          <Markdownish text={r.response} />
        </View>
      ) : null}
    </Card>
  );
}

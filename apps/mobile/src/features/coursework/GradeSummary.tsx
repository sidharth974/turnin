import { View } from 'react-native';

import { Markdownish } from '@/components/ui/markdownish';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Row, Section } from '@/components/ui/layout';
import { Text } from '@/components/ui/text';
import { formatScore, percent } from '@/lib/format';
import { normalizeRubricScores, scoreFraction, type RubricItem } from '@/lib/grading';
import { useTheme } from '@/theme/theme-provider';

/** Student-facing grade, flat: ring + score, late penalty note, rubric rows, feedback. Only mounted once published. */
export function GradeSummary({ score, points, rubric, rubricScores, feedback, penaltyPct }: { score: number; points: number; rubric: RubricItem[] | null; rubricScores: unknown; feedback: string | null; penaltyPct?: number | null }) {
  const { colors } = useTheme();
  const frac = scoreFraction(score, points);
  const scores = normalizeRubricScores(rubricScores);
  return (
    <View style={{ gap: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <ProgressRing progress={frac ?? 0} size={72} stroke={8} color={colors.status.graded} label="Score">
          <Text size={16} weight="bold">
            {frac != null ? percent(frac) : '-'}
          </Text>
        </ProgressRing>
        <View style={{ flex: 1, gap: 2 }}>
          <Text size={28} weight="bold" accessibilityLabel={`Score ${formatScore(score, points)}`}>
            {formatScore(score, points)}
          </Text>
          {penaltyPct ? (
            <Text variant="caption" color="warn">
              Includes a {penaltyPct}% late penalty.
            </Text>
          ) : null}
        </View>
      </View>
      {rubric && rubric.length > 0 ? (
        <Section title="Rubric">
          {rubric.map((r) => {
            const got = scores.find((s) => s.id === r.id);
            return <Row key={r.id} title={r.label} secondary={got?.comment || undefined} value={formatScore(got?.points ?? 0, r.points)} />;
          })}
        </Section>
      ) : null}
      {feedback?.trim() ? (
        <Section title="Feedback" card={false}>
          <Markdownish text={feedback} />
        </Section>
      ) : null}
    </View>
  );
}

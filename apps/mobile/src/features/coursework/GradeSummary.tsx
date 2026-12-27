import { View } from 'react-native';

import { Markdownish } from '@/components/ui/markdownish';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Section } from '@/components/ui/layout';
import { Text } from '@/components/ui/text';
import { formatScore, percent } from '@/lib/format';
import { normalizeRubricScores, scoreFraction, type RubricItem } from '@/lib/grading';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** Student-facing grade: ring + score, late penalty note, rubric breakdown, feedback. Only mounted once published. */
export function GradeSummary({ score, points, rubric, rubricScores, feedback, penaltyPct }: { score: number; points: number; rubric: RubricItem[] | null; rubricScores: unknown; feedback: string | null; penaltyPct?: number | null }) {
  const { colors } = useTheme();
  const frac = scoreFraction(score, points);
  const scores = normalizeRubricScores(rubricScores);
  return (
    <View style={{ gap: 16 }}>
      <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <ProgressRing progress={frac ?? 0} size={72} stroke={8} color={colors.status.graded} label="Score">
          <Text size={16} weight="bold">
            {frac != null ? percent(frac) : '-'}
          </Text>
        </ProgressRing>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" color="muted">
            Your score
          </Text>
          <Text size={26} weight="bold" accessibilityLabel={`Score ${formatScore(score, points)}`}>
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
            return (
              <View key={r.id} style={{ padding: 14, gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text size={14.5} weight="medium" style={{ flex: 1 }}>
                    {r.label}
                  </Text>
                  <Text size={14.5} weight="bold">
                    {formatScore(got?.points ?? 0, r.points)}
                  </Text>
                </View>
                {got?.comment ? (
                  <Text variant="meta" color="muted">
                    {got.comment}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </Section>
      ) : null}
      {feedback?.trim() ? (
        <Section title="Feedback" card={false}>
          <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, padding: 16 }}>
            <Markdownish text={feedback} />
          </View>
        </Section>
      ) : null}
    </View>
  );
}

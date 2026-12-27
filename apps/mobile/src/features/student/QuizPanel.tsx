import { Circle, CircleDot, Square, SquareCheck } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { EmptyState, SkeletonRows } from '@/components/ui/feedback';
import { TextField } from '@/components/ui/forms';
import { Button, HAIRLINE } from '@/components/ui/primitives';
import { ProgressRing } from '@/components/ui/progress-ring';
import { Text } from '@/components/ui/text';
import { SaveIndicator } from '@/features/student/SaveIndicator';
import type { useAnswerDraft } from '@/features/student/useAnswerDraft';
import { answeredCount, isAnswered, type QuizAnswer, type QuizQuestion } from '@/lib/quiz';
import { useTheme } from '@/theme/theme-provider';
import { radius, TOUCH } from '@/theme/tokens';

type Draft = ReturnType<typeof useAnswerDraft>;

/** Quiz taking: all questions on one page, autosaved, progress ring. Answers: mcq = index, multi = index[], short = text. */
export function QuizPanel({ questions, loading, error, onRetry, draft, editable }: { questions: QuizQuestion[] | undefined; loading: boolean; error: boolean; onRetry: () => void; draft: Draft; editable: boolean }) {
  const { colors } = useTheme();
  if (loading) return <SkeletonRows count={3} />;
  if (error || !questions) return <EmptyState title="Could not load the questions" message="Check your connection and try again." action={<Button label="Try again" variant="secondary" onPress={onRetry} />} />;
  if (questions.length === 0) return <EmptyState title="No questions yet" message="Your professor has not added questions to this quiz." />;
  const done = answeredCount(questions, draft.quiz as Record<string, QuizAnswer>);
  return (
    <View style={{ gap: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <ProgressRing progress={done / questions.length} size={44} stroke={3} label="Questions answered">
          <Text size={12} weight="medium">
            {done}/{questions.length}
          </Text>
        </ProgressRing>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="rowTitle">
            {done === questions.length ? 'All answered' : `${questions.length - done} left`}
          </Text>
          {editable ? <SaveIndicator status={draft.status} savedAt={draft.savedAt} error={draft.error} /> : null}
        </View>
      </View>
      {questions.map((q, i) => {
        const a = draft.quiz[q.id] as QuizAnswer;
        return (
          <View key={q.id} style={{ gap: 10, paddingTop: i > 0 ? 8 : 0, borderTopWidth: i > 0 ? HAIRLINE : 0, borderTopColor: colors.border }} accessibilityLabel={`Question ${i + 1} of ${questions.length}`}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Text variant="rowTitle" style={{ flex: 1 }}>
                {i + 1}. {q.prompt}
              </Text>
              <Text variant="caption" color="muted">
                {q.points} pt{q.points === 1 ? '' : 's'}
              </Text>
            </View>
            {q.kind === 'short' ? (
              <TextField value={typeof a === 'string' ? a : ''} onChangeText={(v) => draft.setAnswer(q.id, v === '' ? null : v)} placeholder="Your answer" editable={editable} accessibilityLabel={`Answer to question ${i + 1}`} autoCapitalize="none" />
            ) : (
              <View style={{ gap: 6 }}>
                {q.kind === 'multi' ? (
                  <Text variant="caption" color="muted">
                    Select all that apply
                  </Text>
                ) : null}
                {q.options.map((opt, oi) => {
                  const on = q.kind === 'mcq' ? a === oi : Array.isArray(a) && a.includes(oi);
                  const Icon = q.kind === 'mcq' ? (on ? CircleDot : Circle) : on ? SquareCheck : Square;
                  return (
                    <Pressable
                      key={oi}
                      accessibilityRole={q.kind === 'mcq' ? 'radio' : 'checkbox'}
                      accessibilityState={{ checked: on, disabled: !editable }}
                      accessibilityLabel={opt}
                      disabled={!editable}
                      onPress={() => {
                        if (q.kind === 'mcq') draft.setAnswer(q.id, oi);
                        else {
                          const cur = Array.isArray(a) ? a : [];
                          const next = on ? cur.filter((x) => x !== oi) : [...cur, oi].sort((x, y) => x - y);
                          draft.setAnswer(q.id, next.length ? next : null);
                        }
                      }}
                      style={{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: radius.field, backgroundColor: on ? colors.surface2 : 'transparent', borderWidth: HAIRLINE, borderColor: on ? colors.text : colors.border }}>
                      <Icon size={16} color={on ? colors.text : colors.muted} strokeWidth={1.5} />
                      <Text size={14} style={{ flex: 1 }}>
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            {!isAnswered(q, a) && editable ? (
              <Text variant="caption" color="muted">
                Not answered yet
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

import { ArrowDown, ArrowUp, Plus, Square, SquareCheck, Circle, CircleDot, Trash2, X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Segmented, TextArea, TextField } from '@/components/ui/forms';
import { Button, HAIRLINE, IconButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { moveItem, newDraftQuestion, type DraftQuestion, type QuizKind } from '@/lib/quiz';
import { useTheme } from '@/theme/theme-provider';
import { TOUCH } from '@/theme/tokens';

/** Question builder: mcq / multi / short with answer key, explanation, points and reordering. */
export function QuizBuilder({ questions, onChange, error }: { questions: DraftQuestion[]; onChange: (q: DraftQuestion[]) => void; error?: string }) {
  const { colors } = useTheme();
  const set = (i: number, p: Partial<DraftQuestion>) => onChange(questions.map((q, j) => (j === i ? { ...q, ...p } : q)));
  const changeKind = (i: number, kind: QuizKind) => {
    const old = questions[i];
    const fresh = newDraftQuestion(kind);
    set(i, { kind, options: fresh.options.length ? (old.options.length >= 2 ? old.options : fresh.options) : [], answer: fresh.answer });
  };
  return (
    <View style={{ gap: 12 }}>
      {questions.map((q, i) => (
        <View key={q.key} style={{ borderTopWidth: HAIRLINE, borderTopColor: colors.border, paddingTop: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text size={14} weight="semibold" style={{ flex: 1 }}>
              Question {i + 1}
            </Text>
            <IconButton icon={ArrowUp} label={`Move question ${i + 1} up`} disabled={i === 0} onPress={() => onChange(moveItem(questions, i, i - 1))} />
            <IconButton icon={ArrowDown} label={`Move question ${i + 1} down`} disabled={i === questions.length - 1} onPress={() => onChange(moveItem(questions, i, i + 1))} />
            <IconButton icon={Trash2} label={`Delete question ${i + 1}`} onPress={() => onChange(questions.filter((_, j) => j !== i))} />
          </View>
          <Segmented accessibilityLabel="Question type" options={[{ value: 'mcq', label: 'Single' }, { value: 'multi', label: 'Multiple' }, { value: 'short', label: 'Short' }]} value={q.kind} onChange={(k) => changeKind(i, k)} />
          <TextArea label="Question" value={q.prompt} onChangeText={(v) => set(i, { prompt: v })} minLines={2} />
          {q.kind === 'short' ? (
            <TextArea label="Accepted answers" hint="One per line. Matching ignores case and extra spaces." value={typeof q.answer === 'string' ? q.answer : ''} onChangeText={(v) => set(i, { answer: v })} minLines={2} />
          ) : (
            <View style={{ gap: 8 }}>
              <Text size={13} weight="semibold" color="text2">
                Options (tap the mark to set the correct {q.kind === 'mcq' ? 'one' : 'ones'})
              </Text>
              {q.options.map((o, oi) => {
                const on = q.kind === 'mcq' ? q.answer === oi : Array.isArray(q.answer) && q.answer.includes(oi);
                const Icon = q.kind === 'mcq' ? (on ? CircleDot : Circle) : on ? SquareCheck : Square;
                return (
                  <View key={oi} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Pressable
                      accessibilityRole={q.kind === 'mcq' ? 'radio' : 'checkbox'}
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`Mark option ${oi + 1} correct`}
                      onPress={() => {
                        if (q.kind === 'mcq') set(i, { answer: oi });
                        else {
                          const cur = Array.isArray(q.answer) ? q.answer : [];
                          set(i, { answer: on ? cur.filter((x) => x !== oi) : [...cur, oi].sort((a, b) => a - b) });
                        }
                      }}
                      style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon size={22} color={on ? colors.ok : colors.muted} strokeWidth={2} />
                    </Pressable>
                    <TextField style={{ flex: 1 }} accessibilityLabel={`Option ${oi + 1}`} value={o} onChangeText={(v) => set(i, { options: q.options.map((x, k) => (k === oi ? v : x)) })} placeholder={`Option ${oi + 1}`} />
                    <IconButton
                      icon={X}
                      label={`Remove option ${oi + 1}`}
                      disabled={q.options.length <= 2}
                      onPress={() => {
                        const options = q.options.filter((_, k) => k !== oi);
                        const answer = q.kind === 'mcq' ? (typeof q.answer === 'number' ? (q.answer === oi ? 0 : q.answer > oi ? q.answer - 1 : q.answer) : 0) : (Array.isArray(q.answer) ? q.answer.filter((x) => x !== oi).map((x) => (x > oi ? x - 1 : x)) : []);
                        set(i, { options, answer });
                      }}
                    />
                  </View>
                );
              })}
              <Button label="Add option" icon={Plus} variant="ghost" compact disabled={q.options.length >= 12} onPress={() => set(i, { options: [...q.options, ''] })} />
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextField style={{ width: 90 }} label="Points" value={String(q.points)} onChangeText={(v) => set(i, { points: Number(v.replace(',', '.')) || 0 })} keyboardType="decimal-pad" />
            <TextField style={{ flex: 1 }} label="Explanation (shown to you in review)" value={q.explanation} onChangeText={(v) => set(i, { explanation: v })} />
          </View>
        </View>
      ))}
      {error ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button label="Add question" icon={Plus} variant="secondary" onPress={() => onChange([...questions, newDraftQuestion('mcq')])} />
    </View>
  );
}

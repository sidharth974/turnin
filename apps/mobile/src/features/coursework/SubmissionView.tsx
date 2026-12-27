import { Check, X } from 'lucide-react-native';
import { View } from 'react-native';

import { Section } from '@/components/ui/layout';
import { Text } from '@/components/ui/text';
import { AttachmentList } from '@/features/coursework/AttachmentList';
import { CodeBlock } from '@/features/coursework/CodeBlock';
import type { AttachmentRef } from '@/lib/api/files';
import { isAnswered, isCorrect, type QuizAnswer, type QuizKeyRow, type QuizQuestion } from '@/lib/quiz';
import { countWords } from '@/lib/drafts';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

export type SubmissionContent = {
  answer_text?: string | null;
  code?: { language: string; files: Record<string, string> } | null;
  quiz_answers?: Record<string, unknown> | null;
  attachments?: AttachmentRef[] | null;
};

function answerText(q: QuizQuestion, a: QuizAnswer): string {
  if (!isAnswered(q, a)) return 'No answer';
  if (q.kind === 'mcq') return q.options[a as number] ?? String(a);
  if (q.kind === 'multi') return (a as number[]).map((i) => q.options[i] ?? String(i)).join(', ');
  return String(a);
}

/** Read-only rendering of what a student turned in: typed answer, code files, quiz answers (vs key for professors), files. */
export function SubmissionView({ kind, content, questions, keys }: { kind: string; content: SubmissionContent; questions?: QuizQuestion[]; keys?: QuizKeyRow[] }) {
  const { colors } = useTheme();
  const keyById = new Map((keys ?? []).map((k) => [k.question_id, k]));
  const files = content.code ? Object.entries(content.code.files) : [];
  return (
    <View style={{ gap: 16 }}>
      {content.answer_text?.trim() ? (
        <Section title={`Answer · ${countWords(content.answer_text)} words`} card={false}>
          <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, padding: 16 }}>
            <Text variant="body" selectable>
              {content.answer_text}
            </Text>
          </View>
        </Section>
      ) : null}
      {kind === 'code' ? (
        <Section title={content.code ? `Code · ${content.code.language}` : 'Code'} card={false}>
          {files.length === 0 ? (
            <Text variant="meta" color="muted">
              No code saved.
            </Text>
          ) : (
            files.map(([name, src]) => <CodeBlock key={name} title={name} code={src} />)
          )}
        </Section>
      ) : null}
      {kind === 'quiz' && questions ? (
        <Section title="Quiz answers" card={false}>
          {questions.map((q, i) => {
            const a = content.quiz_answers?.[q.id] as QuizAnswer;
            const k = keyById.get(q.id);
            const ok = k ? isCorrect(q, k, a) : null;
            return (
              <View key={q.id} style={{ backgroundColor: colors.surface, borderRadius: radius.card, padding: 14, gap: 6 }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                  {ok != null ? (
                    <View accessible accessibilityLabel={ok ? 'Correct' : 'Incorrect'} style={{ marginTop: 2 }}>
                      {ok ? <Check size={18} color={colors.ok} strokeWidth={2.4} /> : <X size={18} color={colors.danger} strokeWidth={2.4} />}
                    </View>
                  ) : null}
                  <Text size={14.5} weight="semibold" style={{ flex: 1 }}>
                    {i + 1}. {q.prompt}
                  </Text>
                  <Text variant="caption" color="muted">
                    {q.points} pt{q.points === 1 ? '' : 's'}
                  </Text>
                </View>
                <Text variant="meta" color="text2">
                  Answer: {answerText(q, a)}
                </Text>
                {k && !ok ? (
                  <Text variant="meta" color="ok">
                    Key: {q.kind === 'short' ? (Array.isArray(k.answer) ? (k.answer as unknown[]).join(' / ') : String(k.answer)) : answerText(q, k.answer as QuizAnswer)}
                  </Text>
                ) : null}
                {k?.explanation ? (
                  <Text variant="caption" color="muted">
                    {k.explanation}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </Section>
      ) : null}
      {content.attachments && content.attachments.length > 0 ? (
        <Section title="Files" card={false}>
          <AttachmentList items={content.attachments} />
        </Section>
      ) : null}
    </View>
  );
}

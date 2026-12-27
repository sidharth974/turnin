/** Quiz helpers: client-side score preview (mirrors the server auto-grader) and builder validation. */

export type QuizKind = 'mcq' | 'multi' | 'short';
export type QuizQuestion = { id: string; ord: number; kind: QuizKind; prompt: string; options: string[]; points: number };
export type QuizKeyRow = { question_id: string; answer: number | number[] | string | string[]; explanation: string | null };
export type QuizAnswer = number | number[] | string | null | undefined;
export type QuizAnswers = Record<string, QuizAnswer>;

/** Same normalisation as the server's `norm_short`: trim, collapse whitespace, lowercase. */
export function normShort(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isAnswered(q: Pick<QuizQuestion, 'kind'>, a: QuizAnswer): boolean {
  if (a == null) return false;
  if (q.kind === 'mcq') return typeof a === 'number';
  if (q.kind === 'multi') return Array.isArray(a) && a.length > 0;
  return typeof a === 'string' && a.trim() !== '';
}

export function answeredCount(questions: QuizQuestion[], answers: QuizAnswers): number {
  return questions.filter((q) => isAnswered(q, answers[q.id])).length;
}

export function isCorrect(q: Pick<QuizQuestion, 'kind'>, key: Pick<QuizKeyRow, 'answer'> | undefined, a: QuizAnswer): boolean {
  if (!key || !isAnswered(q, a)) return false;
  if (q.kind === 'mcq') return typeof a === 'number' && a === key.answer;
  if (q.kind === 'multi') {
    if (!Array.isArray(a) || !Array.isArray(key.answer)) return false;
    const x = [...new Set(a.map(Number))].sort((p, r) => p - r);
    const y = [...new Set((key.answer as number[]).map(Number))].sort((p, r) => p - r);
    return x.length === y.length && x.every((v, i) => v === y[i]);
  }
  const accepted = Array.isArray(key.answer) ? (key.answer as unknown[]).map(String) : [String(key.answer)];
  return typeof a === 'string' && accepted.some((t) => normShort(t) === normShort(a));
}

/** Score out of `assignmentPoints` (question points are weights), minus an optional late penalty percent. */
export function scoreQuiz(questions: QuizQuestion[], keys: QuizKeyRow[], answers: QuizAnswers, assignmentPoints: number, penaltyPct = 0): { earned: number; total: number; score: number; correct: number } {
  const byId = new Map(keys.map((k) => [k.question_id, k]));
  let earned = 0;
  let total = 0;
  let correct = 0;
  for (const q of questions) {
    total += q.points;
    if (isCorrect(q, byId.get(q.id), answers[q.id])) {
      earned += q.points;
      correct++;
    }
  }
  const raw = total > 0 ? (earned / total) * assignmentPoints : 0;
  return { earned, total, correct, score: Math.round(raw * (1 - Math.min(100, Math.max(0, penaltyPct)) / 100) * 100) / 100 };
}

export type DraftQuestion = { key: string; kind: QuizKind; prompt: string; options: string[]; points: number; answer: number | number[] | string; explanation: string };

export function newDraftQuestion(kind: QuizKind = 'mcq'): DraftQuestion {
  const key = `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  if (kind === 'short') return { key, kind, prompt: '', options: [], points: 1, answer: '', explanation: '' };
  return { key, kind, prompt: '', options: ['', ''], points: 1, answer: kind === 'multi' ? [] : 0, explanation: '' };
}

/** Returns one message per problem (empty when the quiz can be saved). */
export function validateQuestions(qs: DraftQuestion[]): string[] {
  const out: string[] = [];
  if (qs.length === 0) out.push('Add at least one question.');
  if (qs.length > 100) out.push('A quiz can have at most 100 questions.');
  qs.forEach((q, i) => {
    const n = `Question ${i + 1}`;
    if (!q.prompt.trim()) out.push(`${n}: write the question.`);
    if (!(q.points > 0)) out.push(`${n}: points must be above 0.`);
    if (q.kind === 'short') {
      if (typeof q.answer !== 'string' || !q.answer.trim()) out.push(`${n}: add the accepted answer.`);
      return;
    }
    const opts = q.options.map((o) => o.trim());
    if (opts.length < 2 || opts.length > 12) out.push(`${n}: use 2 to 12 options.`);
    if (opts.some((o) => !o)) out.push(`${n}: fill in every option or remove the empty ones.`);
    if (q.kind === 'mcq' && (typeof q.answer !== 'number' || q.answer < 0 || q.answer >= opts.length)) out.push(`${n}: choose the correct option.`);
    if (q.kind === 'multi' && (!Array.isArray(q.answer) || q.answer.length === 0)) out.push(`${n}: tick every correct option.`);
  });
  return out;
}

/** Payload for `set_quiz_questions`. */
export function questionsPayload(qs: DraftQuestion[]) {
  return qs.map((q) => ({
    kind: q.kind,
    prompt: q.prompt.trim(),
    options: q.kind === 'short' ? [] : q.options.map((o) => o.trim()),
    points: q.points,
    answer: q.kind === 'short' ? (typeof q.answer === 'string' ? q.answer.split('\n').map((s) => s.trim()).filter(Boolean) : q.answer) : q.answer,
    explanation: q.explanation.trim(),
  }));
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

/** Inverse of `questionsPayload` for editing: server rows + keys -> builder state. */
export function draftQuestionsFrom(questions: QuizQuestion[], keys: QuizKeyRow[]): DraftQuestion[] {
  const byId = new Map(keys.map((k) => [k.question_id, k]));
  return questions
    .slice()
    .sort((a, b) => a.ord - b.ord)
    .map((q) => {
      const k = byId.get(q.id);
      let answer: DraftQuestion['answer'] = q.kind === 'multi' ? [] : q.kind === 'mcq' ? 0 : '';
      if (k) {
        if (q.kind === 'short') answer = Array.isArray(k.answer) ? (k.answer as unknown[]).map(String).join('\n') : String(k.answer);
        else answer = k.answer as number | number[];
      }
      return { key: q.id, kind: q.kind, prompt: q.prompt, options: q.options ?? [], points: q.points, answer, explanation: k?.explanation ?? '' };
    });
}

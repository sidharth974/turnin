import { answeredCount, draftQuestionsFrom, isAnswered, isCorrect, moveItem, newDraftQuestion, normShort, questionsPayload, scoreQuiz, validateQuestions, type QuizKeyRow, type QuizQuestion } from '@/lib/quiz';

const qs: QuizQuestion[] = [
  { id: 'q1', ord: 1, kind: 'mcq', prompt: 'a', options: ['x', 'y'], points: 2 },
  { id: 'q2', ord: 2, kind: 'multi', prompt: 'b', options: ['x', 'y', 'z'], points: 2 },
  { id: 'q3', ord: 3, kind: 'short', prompt: 'c', options: [], points: 1 },
];
const keys: QuizKeyRow[] = [
  { question_id: 'q1', answer: 1, explanation: null },
  { question_id: 'q2', answer: [0, 2], explanation: 'because' },
  { question_id: 'q3', answer: ['Paris', 'paris france'], explanation: null },
];

describe('quiz scoring', () => {
  test('normShort', () => expect(normShort('  PaRis   France ')).toBe('paris france'));
  test('all correct', () => {
    const r = scoreQuiz(qs, keys, { q1: 1, q2: [2, 0], q3: ' PARIS ' }, 10);
    expect(r).toEqual({ earned: 5, total: 5, correct: 3, score: 10 });
  });
  test('partial and weighting', () => {
    expect(scoreQuiz(qs, keys, { q1: 1, q2: [0], q3: 'rome' }, 10).score).toBe(4);
  });
  test('unanswered scores zero', () => expect(scoreQuiz(qs, keys, {}, 10).score).toBe(0));
  test('late penalty', () => expect(scoreQuiz(qs, keys, { q1: 1, q2: [0, 2], q3: 'paris' }, 10, 20).score).toBe(8));
  test('answered helpers', () => {
    expect(isAnswered(qs[0], 0)).toBe(true);
    expect(isAnswered(qs[1], [])).toBe(false);
    expect(isAnswered(qs[2], '  ')).toBe(false);
    expect(answeredCount(qs, { q1: 0, q3: 'x' })).toBe(2);
    expect(isCorrect(qs[0], undefined, 1)).toBe(false);
  });
});

describe('quiz builder', () => {
  test('validate empty and bad questions', () => {
    expect(validateQuestions([])[0]).toMatch(/at least one/);
    const q = newDraftQuestion('mcq');
    expect(validateQuestions([q]).join(' ')).toMatch(/write the question/);
    q.prompt = 'Q';
    q.options = ['a', ''];
    expect(validateQuestions([q]).join(' ')).toMatch(/every option/);
    q.options = ['a', 'b'];
    expect(validateQuestions([q])).toEqual([]);
  });
  test('multi needs a ticked answer; short needs text', () => {
    const m = { ...newDraftQuestion('multi'), prompt: 'm', options: ['a', 'b'] };
    expect(validateQuestions([m]).join(' ')).toMatch(/correct option/);
    const s = { ...newDraftQuestion('short'), prompt: 's' };
    expect(validateQuestions([s]).join(' ')).toMatch(/accepted answer/);
  });
  test('payload and round trip', () => {
    const s = { ...newDraftQuestion('short'), prompt: 's', answer: 'Paris\nparis france' };
    const p = questionsPayload([s]);
    expect(p[0].answer).toEqual(['Paris', 'paris france']);
    const back = draftQuestionsFrom(qs, keys);
    expect(back[2].answer).toBe('Paris\nparis france');
    expect(back[1].answer).toEqual([0, 2]);
    expect(back[1].explanation).toBe('because');
  });
  test('moveItem', () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 1, 1)).toEqual([1, 2, 3]);
    expect(moveItem([1, 2, 3], 5, 0)).toEqual([1, 2, 3]);
  });
});

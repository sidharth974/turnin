import { activeFilterCount, applyDoubtFilters, DEFAULT_DOUBT_FILTERS, groupSimilarDoubts, similarQueryText, slaInfo, sortInbox, titleSimilarity, titleTokens, validateDoubt } from '@/lib/doubts';

const NOW = new Date('2026-03-10T12:00:00Z').getTime();
const at = (ms: number) => new Date(NOW + ms).toISOString();
const H = 3_600_000;
const D = 24 * H;

describe('slaInfo', () => {
  it('counts down for open doubts', () => {
    expect(slaInfo({ status: 'open', sla_due_at: at(5 * H) }, NOW)).toEqual({ state: 'soon', label: 'Reply due in 5h', overdue: false });
    expect(slaInfo({ status: 'open', sla_due_at: at(3 * D) }, NOW)).toMatchObject({ state: 'ok', label: 'Reply due in 3d' });
  });
  it('flags overdue', () => {
    expect(slaInfo({ status: 'open', sla_due_at: at(-2 * D) }, NOW)).toEqual({ state: 'overdue', label: 'Reply overdue by 2d', overdue: true });
  });
  it('says due now within a minute', () => {
    expect(slaInfo({ status: 'open', sla_due_at: at(20_000) }, NOW).label).toBe('Reply due now');
  });
  it('reports whether answered doubts met the target', () => {
    expect(slaInfo({ status: 'answered', sla_due_at: at(H), answered_at: at(-H) }, NOW).label).toBe('Answered in time');
    expect(slaInfo({ status: 'resolved', sla_due_at: at(-5 * H), answered_at: at(-H) }, NOW).label).toBe('Answered after the target time');
  });
  it('is empty without an SLA', () => {
    expect(slaInfo({ status: 'open', sla_due_at: null }, NOW).state).toBe('none');
    expect(slaInfo({ status: 'answered', sla_due_at: at(H), answered_at: null }, NOW).state).toBe('none');
  });
});

describe('sortInbox', () => {
  it('puts open first, by SLA, then answered and resolved newest first', () => {
    const mk = (id: string, status: 'open' | 'answered' | 'resolved', sla: number | null, created: number) => ({ id, status, sla_due_at: sla === null ? null : at(sla), created_at: at(created) });
    const list = [mk('res', 'resolved', null, -H), mk('late', 'open', -D, -3 * D), mk('soon', 'open', H, -2 * D), mk('nosla', 'open', null, -D), mk('ans', 'answered', null, -5 * H)];
    expect(sortInbox(list).map((d) => d.id)).toEqual(['late', 'soon', 'nosla', 'ans', 'res']);
  });
});

describe('filters', () => {
  const d = (o: Partial<{ status: 'open' | 'answered' | 'resolved'; assignment_id: string | null; is_mine: boolean; title: string; body: string; reply_count: number; question_ref: string | null }>) => ({ status: 'open' as const, assignment_id: null, is_mine: false, title: 't', body: 'b', reply_count: 0, question_ref: null, ...o });
  it('applies status, mine, unanswered, assignment and search', () => {
    const list = [d({ title: 'Segfault in Q3', question_ref: 'Q3' }), d({ status: 'answered', reply_count: 2, is_mine: true }), d({ assignment_id: 'a1', body: 'pointer arithmetic' })];
    expect(applyDoubtFilters(list, { ...DEFAULT_DOUBT_FILTERS, status: 'answered' })).toHaveLength(1);
    expect(applyDoubtFilters(list, { ...DEFAULT_DOUBT_FILTERS, mine: true })).toHaveLength(1);
    expect(applyDoubtFilters(list, { ...DEFAULT_DOUBT_FILTERS, unanswered: true })).toHaveLength(2);
    expect(applyDoubtFilters(list, { ...DEFAULT_DOUBT_FILTERS, assignmentId: 'a1' })).toHaveLength(1);
    expect(applyDoubtFilters(list, { ...DEFAULT_DOUBT_FILTERS, query: 'q3' })).toHaveLength(1);
    expect(applyDoubtFilters(list, { ...DEFAULT_DOUBT_FILTERS, query: 'POINTER' })).toHaveLength(1);
  });
  it('counts active filters without the search text', () => {
    expect(activeFilterCount({ ...DEFAULT_DOUBT_FILTERS, query: 'x' })).toBe(0);
    expect(activeFilterCount({ status: 'open', assignmentId: 'a', mine: true, unanswered: true, query: '' })).toBe(4);
  });
});

describe('similar titles', () => {
  it('tokenises without stop words and plural s', () => {
    expect(titleTokens('How does the Linked Lists work?')).toEqual(['linked', 'list', 'work']);
  });
  it('scores overlap', () => {
    expect(titleSimilarity('Segfault when freeing linked list', 'Segfault freeing a linked list node')).toBeGreaterThan(0.5);
    expect(titleSimilarity('Segfault freeing list', 'Quiz 2 deadline extension')).toBe(0);
    expect(titleSimilarity('', 'x y')).toBe(0);
  });
  it('groups repeated questions, largest first, ignoring singletons', () => {
    const mk = (id: string, title: string) => ({ id, title, created_at: '2026-03-01T00:00:00Z' });
    const groups = groupSimilarDoubts([mk('1', 'Segfault freeing linked list'), mk('2', 'Segfault when freeing linked list'), mk('3', 'Deadline for lab 4'), mk('4', 'segfault freeing the linked list node'), mk('5', 'Lab 4 deadline question')]);
    expect(groups).toHaveLength(2);
    expect(groups[0].items.map((x) => x.id)).toEqual(['1', '2', '4']);
    expect(groups[1].items.map((x) => x.id)).toEqual(['3', '5']);
  });
  it('builds the similar_doubts query only when long enough', () => {
    expect(similarQueryText('Hi', '')).toBeNull();
    expect(similarQueryText('Segfault in linked list', 'free() crashes')).toContain('Segfault');
  });
});

describe('validateDoubt', () => {
  it('requires a title and details', () => {
    expect(validateDoubt({ title: 'ab', body: 'short' })).toEqual({ title: expect.any(String), body: expect.any(String) });
    expect(validateDoubt({ title: 'Why does Q3 fail?', body: 'It prints nothing at all.' })).toEqual({});
    expect(validateDoubt({ title: 'Why does Q3 fail?', body: 'It prints nothing at all.', questionRef: 'x'.repeat(61) }).questionRef).toBeDefined();
  });
});

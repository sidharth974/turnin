import { draftFromAssignment, draftToPayload, emptyDraft, newRubricItem, parseExtList, settingsFromDraft, statusForPublish, testsPayload, validateDraft } from '@/lib/composer';

const FUTURE = new Date(Date.now() + 5 * 86_400_000).toISOString();

describe('composer validation', () => {
  test('title and points are required', () => {
    const d = emptyDraft('written');
    d.points = '0';
    const e = validateDraft(d, 'draft');
    expect(e.title).toBeTruthy();
    expect(e.points).toBeTruthy();
  });
  test('publish needs a deadline in the future', () => {
    const d = { ...emptyDraft('written'), title: 'T' };
    expect(validateDraft(d, 'draft')).toEqual({});
    expect(validateDraft(d, 'publish').due_at).toMatch(/deadline/);
    expect(validateDraft({ ...d, due_at: '2020-01-01T00:00:00.000Z' }, 'publish').due_at).toMatch(/past/);
    expect(validateDraft({ ...d, due_at: FUTURE }, 'publish')).toEqual({});
  });
  test('publish time must precede deadline; cutoff after deadline', () => {
    const d = { ...emptyDraft('written'), title: 'T', due_at: FUTURE, publish_at: new Date(Date.now() + 9 * 86_400_000).toISOString() };
    expect(validateDraft(d, 'draft').publish_at).toBeTruthy();
    const l = { ...emptyDraft('written'), title: 'T', due_at: FUTURE, allow_late: true, cutoff_at: '2020-01-01T00:00:00.000Z' };
    expect(validateDraft(l, 'draft').cutoff_at).toBeTruthy();
  });
  test('rubric must add up', () => {
    const d = { ...emptyDraft('written'), title: 'T', rubric: [{ ...newRubricItem(), label: 'A', points: 30 }] };
    expect(validateDraft(d, 'draft').rubric).toMatch(/add up/);
    d.rubric[0].points = 100;
    expect(validateDraft(d, 'draft').rubric).toBeUndefined();
  });
  test('code needs tests to publish and valid starter names', () => {
    const d = { ...emptyDraft('code'), title: 'T', due_at: FUTURE, tests: [] };
    expect(validateDraft(d, 'publish').tests).toMatch(/test case/);
    const s = { ...emptyDraft('code'), title: 'T', starter_files: [{ key: '1', name: '../x', content: '' }] };
    expect(validateDraft(s, 'draft').starter).toBeTruthy();
  });
  test('quiz validates questions once typed', () => {
    const d = { ...emptyDraft('quiz'), title: 'T' };
    expect(validateDraft(d, 'draft').questions).toBeUndefined();
    expect(validateDraft(d, 'publish').questions).toBeTruthy();
  });
});

describe('composer payload', () => {
  test('parseExtList', () => expect(parseExtList('.PDF, docx; pdf  py')).toEqual(['pdf', 'docx', 'py']));
  test('written/file settings', () => {
    const d = { ...emptyDraft('file'), allowed_ext: 'pdf, .png', max_files: '3', max_mb: '10' };
    expect(settingsFromDraft(d)).toEqual({ allowed_ext: ['pdf', 'png'], max_files: 3, max_mb: 10 });
  });
  test('code settings', () => {
    const d = { ...emptyDraft('code'), languages: ['python'], show_hidden_results: true };
    expect(settingsFromDraft(d)).toEqual({ languages: ['python'], time_limit_ms: 2000, memory_mb: 256, show_hidden_results: true });
  });
  test('create payload vs update patch', () => {
    const d = { ...emptyDraft('code'), title: ' Sort ', points: '50', due_at: FUTURE, starter_files: [{ key: 'k', name: 'main.py', content: 'x' }] };
    const c = draftToPayload(d, 'published', ['att1']);
    expect(c).toMatchObject({ kind: 'code', status: 'published', title: 'Sort', points: 50, attachment_ids: ['att1'], starter_files: { 'main.py': 'x' } });
    const u = draftToPayload(d, 'published', [], true);
    expect(u).not.toHaveProperty('kind');
    expect(u).not.toHaveProperty('status');
    expect(u).not.toHaveProperty('attachment_ids');
  });
  test('late policy only when allowed', () => {
    const d = { ...emptyDraft('written'), title: 'T', allow_late: true, penalty_per_day: '5', cutoff_at: FUTURE };
    expect(draftToPayload(d, 'draft').late_policy).toEqual({ allow_late: true, penalty_per_day: 5, cutoff_at: FUTURE });
    expect(draftToPayload({ ...d, allow_late: false }, 'draft').late_policy).toEqual({ allow_late: false, penalty_per_day: 0, cutoff_at: null });
  });
  test('tests payload', () => {
    expect(testsPayload([{ key: 'k', name: ' A ', stdin: '1', expected_stdout: '2', is_hidden: true, points: '2.5', compare: 'tokens' }])).toEqual([{ name: 'A', stdin: '1', expected_stdout: '2', is_hidden: true, points: 2.5, compare: 'tokens' }]);
  });
  test('scheduled vs published', () => {
    const d = emptyDraft('written');
    expect(statusForPublish({ ...d, publish_at: FUTURE })).toBe('scheduled');
    expect(statusForPublish(d)).toBe('published');
  });
  test('round trip from server row', () => {
    const d = draftFromAssignment({ kind: 'file', title: 'T', instructions: 'i', points: 20, due_at: FUTURE, publish_at: null, late_policy: { allow_late: true, penalty_per_day: 5, cutoff_at: null }, allow_resubmit: false, settings: { allowed_ext: ['pdf'], max_files: 2, max_mb: 5 }, rubric: [], starter_files: {} });
    expect(d).toMatchObject({ kind: 'file', points: '20', allow_late: true, penalty_per_day: '5', allowed_ext: 'pdf', max_files: '2', allow_resubmit: false });
  });
});

import { categoryFor, groupByDay, parsePushPrefs, DEFAULT_PUSH_PREFS, shouldShowPush, unreadCount } from '@/lib/notifications';

describe('groupByDay', () => {
  const now = new Date(2026, 2, 10, 15, 0, 0);
  const mk = (id: string, d: Date) => ({ id, created_at: d.toISOString(), read_at: null });
  it('groups by local day, newest first, with relative labels', () => {
    const list = [mk('old', new Date(2026, 2, 1, 9)), mk('t1', new Date(2026, 2, 10, 8)), mk('y1', new Date(2026, 2, 9, 20)), mk('t2', new Date(2026, 2, 10, 14))];
    const groups = groupByDay(list, now);
    expect(groups.map((g) => g.label.split(',')[0])).toEqual(['Today', 'Yesterday', expect.any(String)]);
    expect(groups[0].items.map((i) => i.id)).toEqual(['t2', 't1']);
    expect(groups[2].items[0].id).toBe('old');
  });
  it('returns nothing for an empty inbox', () => {
    expect(groupByDay([], now)).toEqual([]);
  });
  it('counts unread', () => {
    expect(unreadCount([{ read_at: null }, { read_at: 'x' }, { read_at: null }])).toBe(2);
  });
});

describe('categories and push preferences', () => {
  it('maps real notification kinds', () => {
    expect(categoryFor('deadline_reminder')).toBe('deadlines');
    expect(categoryFor('grade_published')).toBe('grades');
    expect(categoryFor('doubt_reply')).toBe('doubts');
    expect(categoryFor('regrade_decision')).toBe('regrades');
    expect(categoryFor('roster_joined')).toBe('course');
    expect(categoryFor('moderation')).toBe('community');
    expect(categoryFor('faculty_decision')).toBe('other');
  });
  it('parses stored prefs defensively', () => {
    expect(parsePushPrefs(null)).toEqual(DEFAULT_PUSH_PREFS);
    expect(parsePushPrefs('not json')).toEqual(DEFAULT_PUSH_PREFS);
    expect(parsePushPrefs('{"doubts":false,"grades":"no"}')).toEqual({ ...DEFAULT_PUSH_PREFS, doubts: false });
  });
  it('decides whether a foreground push is shown', () => {
    const prefs = { ...DEFAULT_PUSH_PREFS, doubts: false };
    expect(shouldShowPush(prefs, { kind: 'doubt_reply' })).toBe(false);
    expect(shouldShowPush(prefs, { kind: 'grade_published' })).toBe(true);
    expect(shouldShowPush(prefs, undefined)).toBe(true);
  });
});

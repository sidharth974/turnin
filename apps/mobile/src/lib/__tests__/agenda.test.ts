import { courseColor, dayKey, dueBucket, groupByDay, groupDue } from '@/lib/agenda';

const at = (s: string) => new Date(s).getTime();

describe('agenda grouping', () => {
  test('groups by local day and sorts', () => {
    const items = [
      { t: new Date(2026, 0, 5, 15).toISOString(), n: 'c' },
      { t: new Date(2026, 0, 4, 9).toISOString(), n: 'a' },
      { t: new Date(2026, 0, 5, 8).toISOString(), n: 'b' },
    ];
    const g = groupByDay(items, (i) => i.t);
    expect(g.map((x) => x.key)).toEqual(['2026-01-04', '2026-01-05']);
    expect(g[1].items.map((i) => i.n)).toEqual(['b', 'c']);
  });
  test('ignores invalid and missing dates', () => {
    expect(groupByDay([{ t: null }, { t: 'nope' }], (i) => i.t)).toEqual([]);
  });
  test('dayKey pads', () => expect(dayKey(new Date(2026, 2, 3))).toBe('2026-03-03'));
});

describe('due buckets', () => {
  const now = new Date(2026, 0, 10, 12, 0).getTime();
  test('bucket boundaries', () => {
    expect(dueBucket(new Date(2026, 0, 10, 11).toISOString(), now)).toBe('overdue');
    expect(dueBucket(new Date(2026, 0, 10, 23, 30).toISOString(), now)).toBe('today');
    expect(dueBucket(new Date(2026, 0, 14).toISOString(), now)).toBe('week');
    expect(dueBucket(new Date(2026, 0, 20).toISOString(), now)).toBe('later');
    expect(dueBucket(null, now)).toBe('none');
  });
  test('groupDue orders buckets and items', () => {
    const list = [
      { d: new Date(2026, 0, 20).toISOString() },
      { d: new Date(2026, 0, 9).toISOString() },
      { d: new Date(2026, 0, 12).toISOString() },
      { d: new Date(2026, 0, 11).toISOString() },
    ];
    const g = groupDue(list, (i) => i.d, now);
    expect(g.map((x) => x.bucket)).toEqual(['overdue', 'week', 'later']);
    expect(g[1].items[0].d).toBe(list[3].d);
  });
  test('courseColor uses own colour else stable fallback', () => {
    expect(courseColor('#112233', 'CS1')).toBe('#112233');
    expect(courseColor('indigo', 'CS101')).toBe(courseColor(null, 'CS101'));
  });
});
void at;

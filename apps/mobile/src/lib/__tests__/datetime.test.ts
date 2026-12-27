import { fromLocalInputValue, roundUpMinutes, toLocalInputValue } from '@/lib/datetime';

describe('datetime-local helpers', () => {
  it('round-trips local values', () => {
    const local = '2026-03-10T09:45';
    const iso = fromLocalInputValue(local)!;
    expect(new Date(iso).toISOString()).toBe(iso);
    expect(toLocalInputValue(iso)).toBe(local);
  });
  it('handles empty / invalid', () => {
    expect(toLocalInputValue(null)).toBe('');
    expect(toLocalInputValue('nope')).toBe('');
    expect(fromLocalInputValue('')).toBeNull();
    expect(fromLocalInputValue('garbage')).toBeNull();
  });
  it('rounds up to the next step', () => {
    const d = roundUpMinutes(new Date(2026, 2, 10, 9, 1), 15);
    expect([d.getHours(), d.getMinutes()]).toEqual([9, 15]);
    const same = roundUpMinutes(new Date(2026, 2, 10, 9, 30), 15);
    expect([same.getHours(), same.getMinutes()]).toEqual([9, 30]);
  });
});

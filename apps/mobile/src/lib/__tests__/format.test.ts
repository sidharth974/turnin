import { dueLabel, dueTone, formatBytes, formatScore, initials, percent, plural, relativeTime, shortDuration, timeLeft } from '@/lib/format';

const NOW = new Date('2026-03-10T12:00:00Z').getTime();
const at = (ms: number) => new Date(NOW + ms).toISOString();
const H = 3_600_000;
const D = 24 * H;

describe('dueLabel', () => {
  it('phrases future deadlines', () => {
    expect(dueLabel(at(3 * H), NOW)).toBe('Due in 3h');
    expect(dueLabel(at(3 * H + 40 * 60_000), NOW)).toBe('Due in 3h');
    expect(dueLabel(at(45 * 60_000), NOW)).toBe('Due in 45m');
    expect(dueLabel(at(2 * D + 5 * H), NOW)).toBe('Due in 2d');
  });
  it('phrases past deadlines', () => {
    expect(dueLabel(at(-2 * D), NOW)).toBe('Overdue by 2d');
    expect(dueLabel(at(-5 * H), NOW)).toBe('Overdue by 5h');
    expect(dueLabel(at(-10 * 60_000), NOW)).toBe('Overdue by 10m');
  });
  it('says Due now within a minute either side', () => {
    expect(dueLabel(at(20_000), NOW)).toBe('Due now');
    expect(dueLabel(at(-20_000), NOW)).toBe('Due now');
  });
});

describe('dueTone / timeLeft / shortDuration', () => {
  it('classifies urgency', () => {
    expect(dueTone(at(-1000), NOW)).toBe('overdue');
    expect(dueTone(at(5 * H), NOW)).toBe('soon');
    expect(dueTone(at(3 * D), NOW)).toBe('later');
  });
  it('formats time left', () => {
    expect(timeLeft(at(-1), NOW)).toBe('closed');
    expect(timeLeft(at(90 * 60_000), NOW)).toBe('1h 30m left');
    expect(timeLeft(at(2 * D + 3 * H), NOW)).toBe('2d 3h left');
    expect(timeLeft(at(8 * 60_000), NOW)).toBe('8m left');
  });
  it('shortDuration picks the largest unit', () => {
    expect(shortDuration(30_000)).toBe('1m');
    expect(shortDuration(-3 * H)).toBe('3h');
  });
});

describe('misc formatters', () => {
  it('relativeTime', () => {
    expect(relativeTime(at(-30_000), NOW)).toBe('just now');
    expect(relativeTime(at(-5 * 60_000), NOW)).toBe('5m ago');
    expect(relativeTime(at(-3 * H), NOW)).toBe('3h ago');
    expect(relativeTime(at(-2 * D), NOW)).toBe('2d ago');
  });
  it('formatBytes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
  it('formatScore and percent', () => {
    expect(formatScore(18, 20)).toBe('18/20');
    expect(formatScore(17.5, 20)).toBe('17.5/20');
    expect(formatScore(null, 20)).toBe('-/20');
    expect(percent(0.856)).toBe('86%');
    expect(percent(null)).toBe('-');
  });
  it('initials and plural', () => {
    expect(initials('Siddharth Shinde')).toBe('SS');
    expect(initials('  ada  ')).toBe('A');
    expect(initials('')).toBe('?');
    expect(initials('Mary Jane Watson')).toBe('MW');
    expect(plural(1, 'course')).toBe('1 course');
    expect(plural(2, 'course')).toBe('2 courses');
  });
});

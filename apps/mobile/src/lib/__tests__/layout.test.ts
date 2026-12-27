import { breakpointFor } from '@/lib/layout';

describe('breakpointFor', () => {
  it('is narrow below 900', () => {
    expect(breakpointFor(320)).toBe('narrow');
    expect(breakpointFor(899)).toBe('narrow');
  });
  it('is wide from 900', () => {
    expect(breakpointFor(900)).toBe('wide');
    expect(breakpointFor(1440)).toBe('wide');
  });
});

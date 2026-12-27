export type CompareMode = 'exact' | 'trim' | 'tokens';

const lf = (s: string) => s.replace(/\r\n?/g, '\n');

/**
 * exact : identical after normalising CRLF/CR to LF.
 * trim  : ignores trailing whitespace on every line and trailing blank lines (and leading/trailing blank lines).
 * tokens: whitespace-separated tokens must match one by one (any amount/kind of whitespace between them).
 */
export function compareOutput(actual: string, expected: string, mode: CompareMode = 'trim'): boolean {
  switch (mode) {
    case 'exact':
      return lf(actual) === lf(expected);
    case 'trim': {
      const norm = (s: string) =>
        lf(s)
          .split('\n')
          .map((l) => l.replace(/[ \t\f\v]+$/g, ''))
          .join('\n')
          .replace(/^\n+/, '')
          .replace(/\n+$/, '');
      return norm(actual) === norm(expected);
    }
    case 'tokens': {
      const a = actual.split(/\s+/).filter(Boolean);
      const e = expected.split(/\s+/).filter(Boolean);
      return a.length === e.length && a.every((t, i) => t === e[i]);
    }
    default:
      return false;
  }
}

export const isCompareMode = (v: unknown): v is CompareMode => v === 'exact' || v === 'trim' || v === 'tokens';

/** Console output helpers (pure). */
const ANSI = /[\u001B\u009B][[\]()#;?]*(?:(?:(?:;[-a-zA-Z\d/#&.:=?%@~_]+)*|[a-zA-Z\d]+(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007|(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~])/g;
const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001A\u001C-\u001F\u007F]/g;

/** Remove ANSI escape sequences and stray control characters, normalise line endings. */
export function stripAnsi(s: string | null | undefined): string {
  if (!s) return '';
  return s.replace(ANSI, '').replace(/\r\n?/g, '\n').replace(CTRL, '');
}

export function formatMemory(kb: number | null | undefined): string {
  if (kb == null || !Number.isFinite(kb) || kb < 0) return '';
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '';
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`;
}

/** Lines of a unified-style comparison between expected and actual output for a failed test. */
export type DiffLine = { kind: 'same' | 'missing' | 'extra'; text: string };
export function diffOutput(expected: string, actual: string, maxLines = 400): DiffLine[] {
  const lines = (v: string) => {
    const t = stripAnsi(v).replace(/\n+$/, '');
    return (t === '' ? [] : t.split('\n')).slice(0, maxLines);
  };
  const a = lines(expected);
  const b = lines(actual);
  // LCS on lines (bounded size)
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ kind: 'same', text: a[i]! });
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) out.push({ kind: 'missing', text: a[i++]! });
    else out.push({ kind: 'extra', text: b[j++]! });
  }
  while (i < n) out.push({ kind: 'missing', text: a[i++]! });
  while (j < m) out.push({ kind: 'extra', text: b[j++]! });
  return out;
}

/** Structured JSON logs. Never pass source code, stdin or program output here. */
type Level = 'debug' | 'info' | 'warn' | 'error';
let silent = false;
export const setSilent = (v: boolean) => {
  silent = v;
};
export function log(level: Level, msg: string, fields: Record<string, unknown> = {}): void {
  if (silent) return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...fields });
  (level === 'error' || level === 'warn' ? process.stderr : process.stdout).write(line + '\n');
}

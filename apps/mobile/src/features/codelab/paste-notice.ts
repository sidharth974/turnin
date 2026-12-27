/** User-facing copy for the paste policy. Never claims more than is true: it deters and records. */
export const PASTE_BLOCKED_NOTICE = 'Pasting is turned off for this assignment. Type your own solution; copying within your own code is fine.';
export const PASTE_POLICY_HINT = 'Pasting is turned off for this assignment. Attempts are recorded and shown to your professor.';
export const PASTE_ALLOWED_HINT = 'Pasting is allowed for this assignment.';
export function blockedSummary(chars: number, attempts: number): string {
  if (attempts <= 0) return '';
  return `${attempts} paste ${attempts === 1 ? 'attempt' : 'attempts'} blocked (${chars} characters)`;
}

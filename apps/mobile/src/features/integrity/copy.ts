/** Plain-language integrity copy (pure). Calm, factual, never accusatory: signals are not proof. */
import type { Risk } from '@/types/db';

export const RISK_LABEL: Record<Risk, string> = { low: 'No concerns', medium: 'Worth a look', high: 'Review suggested' };
export const RISK_HINT: Record<Risk, string> = {
  low: 'The writing pattern looks ordinary.',
  medium: 'A few signals stand out. They have common innocent explanations.',
  high: 'Several signals stand out. Read the details before deciding anything.',
};

export type IntegrityStatsLike = { typed_chars: number; blocked_paste_chars: number; unexplained_chars: number; blur_count: number; blur_seconds: number; paste_attempts?: number; active_minutes: number };

const mins = (s: number) => (s < 90 ? `${Math.round(s)} seconds` : `${Math.round(s / 60)} minutes`);

/** One sentence per server reason code. Unknown codes fall back to a readable form. */
export function reasonText(code: string, s?: IntegrityStatsLike): string {
  switch (code) {
    case 'unexplained_chars_high':
      return `A large amount of text${s ? ` (about ${s.unexplained_chars} characters)` : ''} appeared in the saved drafts without matching typing in the editor.`;
    case 'unexplained_chars_medium':
      return `Some text${s ? ` (about ${s.unexplained_chars} characters)` : ''} appeared in the saved drafts without matching typing in the editor.`;
    case 'paste_attempts_high':
      return `Many paste attempts were blocked${s?.paste_attempts ? ` (${s.paste_attempts})` : ''}.`;
    case 'paste_attempts_medium':
      return `Several paste attempts were blocked${s?.paste_attempts ? ` (${s.paste_attempts})` : ''}.`;
    case 'focus_loss_high':
      return `The editor was left often or for long${s ? ` (${s.blur_count} times, ${mins(s.blur_seconds)} in total)` : ''}.`;
    case 'focus_loss_medium':
      return `The editor was left several times${s ? ` (${s.blur_count} times, ${mins(s.blur_seconds)} in total)` : ''}.`;
    case 'similarity_confirmed':
      return 'A similarity match involving this work was confirmed by a professor.';
    case 'similarity_high':
      return 'This work is very similar to another submission.';
    case 'similarity_medium':
      return 'This work shares a notable part with another submission.';
    case 'low_typing_ratio':
      return 'Only a small share of the final text was typed in the editor.';
    default:
      return code.replace(/_/g, ' ');
  }
}

export const SIGNALS_DISCLAIMER =
  'These are signals, not proof. Autocorrect, voice typing, switching devices, working offline or copying inside the editor can look unusual. Use them to start a conversation, not to decide.';

export const CASE_OUTCOME_LABEL: Record<string, string> = {
  cleared: 'Cleared: no further action',
  warning: 'Warning: noted, no penalty',
  penalty: 'Penalty applied',
  referred: 'Referred to the institution',
};

export const CASE_STATUS_LABEL: Record<string, string> = { open: 'Waiting for your response', responded: 'Response sent', resolved: 'Resolved' };

export const percentLabel = (score: number): string => `${Math.round(Math.max(0, Math.min(1, score)) * 100)}%`;
export const matchTone = (score: number): 'danger' | 'warn' | 'neutral' => (score >= 0.85 ? 'danger' : score >= 0.6 ? 'warn' : 'neutral');

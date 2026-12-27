/**
 * Integrity risk scoring. This is a TypeScript mirror of the SQL trigger `turnin_private.integrity_risk()`
 * (same thresholds, same reason codes) so the logic can be unit-tested and reused (exports, previews).
 *
 * Thresholds live in ONE app_config row, key `risk_thresholds` (jsonb object, seeded by the DB):
 *   unexplained_medium / unexplained_high      unexplained_chars (absolute count of characters that appeared without typing)
 *   paste_attempts_medium / _high              blocked paste attempts
 *   blur_count_medium / _high                  times the editor lost focus
 *   blur_seconds_medium / _high                seconds with the editor out of focus
 *   similarity_medium / _high                  max cohort similarity 0..1
 *   low_typing_ratio, low_typing_min_chars     typed_chars / final length below the ratio for answers >= min chars
 */
export type Level = 'low' | 'medium' | 'high';

/** The app_config key that holds the thresholds object. */
export const RISK_CONFIG_KEY = 'risk_thresholds';
/** Every field read from that object. */
export const RISK_THRESHOLD_FIELDS = [
  'unexplained_medium', 'unexplained_high',
  'paste_attempts_medium', 'paste_attempts_high',
  'blur_count_medium', 'blur_count_high',
  'blur_seconds_medium', 'blur_seconds_high',
  'similarity_medium', 'similarity_high',
  'low_typing_ratio', 'low_typing_min_chars',
] as const;
export type RiskField = (typeof RISK_THRESHOLD_FIELDS)[number];
export type RiskThresholds = Record<RiskField, number>;

export const DEFAULT_RISK_THRESHOLDS: RiskThresholds = {
  unexplained_medium: 150, unexplained_high: 500,
  paste_attempts_medium: 5, paste_attempts_high: 20,
  blur_count_medium: 30, blur_count_high: 100,
  blur_seconds_medium: 1800, blur_seconds_high: 5400,
  similarity_medium: 0.6, similarity_high: 0.85,
  low_typing_ratio: 0.2, low_typing_min_chars: 200,
};

export interface IntegrityStats {
  typed_chars: number;
  unexplained_chars: number;
  paste_attempts?: number;
  blur_count?: number;
  blur_seconds?: number;
  revisions?: number;
  /** max similarity over open/confirmed matches, null when none */
  similarity_max?: number | null;
  similarity_confirmed?: boolean;
  /** length of the submitted answer/code in characters */
  final_chars?: number;
}

export interface RiskResult {
  risk: Level;
  reasons: string[];
}

/** Merges the app_config value over the defaults, ignoring non-numeric entries. */
export function thresholdsFromConfig(value: unknown): RiskThresholds {
  const out = { ...DEFAULT_RISK_THRESHOLDS };
  if (value && typeof value === 'object') {
    for (const f of RISK_THRESHOLD_FIELDS) {
      const v = (value as Record<string, unknown>)[f];
      if (typeof v === 'number' && Number.isFinite(v)) out[f] = v;
    }
  }
  return out;
}

export function scoreRisk(s: IntegrityStats, t: RiskThresholds = DEFAULT_RISK_THRESHOLDS): RiskResult {
  let risk = 0;
  const reasons: string[] = [];
  const n = (v: number | undefined | null) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

  if (n(s.unexplained_chars) >= t.unexplained_high) (risk = 2, reasons.push('unexplained_chars_high'));
  else if (n(s.unexplained_chars) >= t.unexplained_medium) (risk = Math.max(risk, 1), reasons.push('unexplained_chars_medium'));

  if (n(s.paste_attempts) >= t.paste_attempts_high) (risk = 2, reasons.push('paste_attempts_high'));
  else if (n(s.paste_attempts) >= t.paste_attempts_medium) (risk = Math.max(risk, 1), reasons.push('paste_attempts_medium'));

  if (n(s.blur_count) >= t.blur_count_high || n(s.blur_seconds) >= t.blur_seconds_high) (risk = 2, reasons.push('focus_loss_high'));
  else if (n(s.blur_count) >= t.blur_count_medium || n(s.blur_seconds) >= t.blur_seconds_medium) (risk = Math.max(risk, 1), reasons.push('focus_loss_medium'));

  const sim = s.similarity_max;
  if (s.similarity_confirmed) (risk = 2, reasons.push('similarity_confirmed'));
  else if (typeof sim === 'number' && sim >= t.similarity_high) (risk = 2, reasons.push('similarity_high'));
  else if (typeof sim === 'number' && sim >= t.similarity_medium) (risk = Math.max(risk, 1), reasons.push('similarity_medium'));

  const len = s.final_chars;
  if (typeof len === 'number' && len >= t.low_typing_min_chars && n(s.revisions) > 0) {
    if (n(s.typed_chars) / len < t.low_typing_ratio) (risk = Math.max(risk, 1), reasons.push('low_typing_ratio'));
  }
  return { risk: (['low', 'medium', 'high'] as const)[risk]!, reasons };
}

/** Human wording for the reason codes (professor UI). */
export const REASON_LABELS: Record<string, string> = {
  unexplained_chars_high: 'A large amount of text appeared without typing',
  unexplained_chars_medium: 'Some text appeared without typing',
  paste_attempts_high: 'Many blocked paste attempts',
  paste_attempts_medium: 'Several blocked paste attempts',
  focus_loss_high: 'The editor was out of focus for a long time',
  focus_loss_medium: 'The editor lost focus repeatedly',
  similarity_confirmed: 'Similarity to another submission was confirmed',
  similarity_high: 'Very similar to another submission',
  similarity_medium: 'Similar to another submission',
  low_typing_ratio: 'Little of the final answer was typed',
};

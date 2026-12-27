import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_RISK_THRESHOLDS, REASON_LABELS, RISK_THRESHOLD_FIELDS, scoreRisk, thresholdsFromConfig } from '../risk.ts';

const base = { typed_chars: 1000, unexplained_chars: 0 };

test('clean typing is low risk', () => {
  assert.deepEqual(scoreRisk({ ...base, paste_attempts: 0, blur_seconds: 30, revisions: 5, final_chars: 1000 }), { risk: 'low', reasons: [] });
});
test('unexplained chars thresholds', () => {
  assert.equal(scoreRisk({ ...base, unexplained_chars: 149 }).risk, 'low');
  assert.deepEqual(scoreRisk({ ...base, unexplained_chars: 150 }), { risk: 'medium', reasons: ['unexplained_chars_medium'] });
  assert.deepEqual(scoreRisk({ ...base, unexplained_chars: 500 }), { risk: 'high', reasons: ['unexplained_chars_high'] });
});
test('paste attempts and focus loss thresholds', () => {
  assert.equal(scoreRisk({ ...base, paste_attempts: 5 }).risk, 'medium');
  assert.equal(scoreRisk({ ...base, paste_attempts: 20 }).risk, 'high');
  assert.equal(scoreRisk({ ...base, blur_count: 30 }).risk, 'medium');
  assert.equal(scoreRisk({ ...base, blur_seconds: 5400 }).risk, 'high');
  assert.equal(scoreRisk({ ...base, blur_count: 5, blur_seconds: 100 }).risk, 'low');
});
test('similarity thresholds and confirmation', () => {
  assert.equal(scoreRisk({ ...base, similarity_max: 0.59 }).risk, 'low');
  assert.equal(scoreRisk({ ...base, similarity_max: 0.6 }).risk, 'medium');
  assert.equal(scoreRisk({ ...base, similarity_max: 0.85 }).risk, 'high');
  assert.deepEqual(scoreRisk({ ...base, similarity_max: 0.1, similarity_confirmed: true }).reasons, ['similarity_confirmed']);
});
test('low typing ratio only for long answers with revisions', () => {
  assert.deepEqual(scoreRisk({ typed_chars: 100, unexplained_chars: 0, revisions: 3, final_chars: 1000 }), { risk: 'medium', reasons: ['low_typing_ratio'] });
  assert.equal(scoreRisk({ typed_chars: 10, unexplained_chars: 0, revisions: 3, final_chars: 100 }).risk, 'low');
  assert.equal(scoreRisk({ typed_chars: 100, unexplained_chars: 0, revisions: 0, final_chars: 1000 }).risk, 'low');
});
test('worst signal wins and reasons accumulate', () => {
  const r = scoreRisk({ ...base, unexplained_chars: 200, paste_attempts: 25, similarity_max: 0.7 });
  assert.equal(r.risk, 'high');
  assert.deepEqual(r.reasons, ['unexplained_chars_medium', 'paste_attempts_high', 'similarity_medium']);
  for (const x of r.reasons) assert.ok(REASON_LABELS[x]);
});
test('thresholds merge from app_config and ignore garbage', () => {
  const t = thresholdsFromConfig({ paste_attempts_medium: 1, paste_attempts_high: 'x', nope: 5 });
  assert.equal(t.paste_attempts_medium, 1);
  assert.equal(t.paste_attempts_high, DEFAULT_RISK_THRESHOLDS.paste_attempts_high);
  assert.equal(scoreRisk({ ...base, paste_attempts: 1 }, t).risk, 'medium');
  assert.deepEqual(thresholdsFromConfig(null), DEFAULT_RISK_THRESHOLDS);
  assert.equal(RISK_THRESHOLD_FIELDS.length, 12);
});

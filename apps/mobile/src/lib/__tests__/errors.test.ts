import { ApiError, errorCode, errorMessage, ERROR_MESSAGES, GENERIC_ERROR, isRetryable, OFFLINE_ERROR } from '@/lib/errors';

describe('errorCode', () => {
  it('reads a bare code', () => expect(errorCode({ message: 'deadline_passed' })).toBe('deadline_passed'));
  it('reads a code with details', () => expect(errorCode(new Error('not_member: course 12'))).toBe('not_member'));
  it('ignores prose', () => expect(errorCode({ message: 'Something odd happened' })).toBeNull());
  it('prefers appCode on ApiError', () => expect(errorCode(new ApiError('x', 'forbidden'))).toBe('forbidden'));
});

describe('errorMessage', () => {
  it('maps stable codes to human copy', () => {
    expect(errorMessage({ message: 'deadline_passed' })).toBe(ERROR_MESSAGES.deadline_passed);
    expect(errorMessage({ message: 'not_on_roster' })).toMatch(/roster/);
    expect(errorMessage({ message: 'grade_run_required' })).toMatch(/Run your code/);
  });
  it('handles strings and transport errors', () => {
    expect(errorMessage('forbidden')).toBe(ERROR_MESSAGES.forbidden);
    expect(errorMessage(new TypeError('Network request failed'))).toBe(OFFLINE_ERROR);
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe(OFFLINE_ERROR);
  });
  it('maps auth failures', () => {
    expect(errorMessage({ message: 'Token has expired or is invalid' })).toMatch(/code/);
    expect(errorMessage({ message: 'JWT expired' })).toMatch(/session/);
  });
  it('falls back to a generic message for unknown input', () => {
    expect(errorMessage(null)).toBe(GENERIC_ERROR);
    expect(errorMessage({ message: 'some_unknown_code' })).toBe(GENERIC_ERROR);
    expect(errorMessage(undefined)).toBe(GENERIC_ERROR);
  });
  it('returns the human message of an ApiError untouched', () => {
    expect(errorMessage(new ApiError('Custom copy', null))).toBe('Custom copy');
  });
  it('every message is a non-empty sentence', () => {
    for (const [k, v] of Object.entries(ERROR_MESSAGES)) {
      expect(k).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(v.length).toBeGreaterThan(8);
    }
  });
});

describe('isRetryable', () => {
  it('does not retry business-rule errors', () => expect(isRetryable({ message: 'deadline_passed' })).toBe(false));
  it('retries network failures', () => expect(isRetryable(new Error('Failed to fetch'))).toBe(true));
});

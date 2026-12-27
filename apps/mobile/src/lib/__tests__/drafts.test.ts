import { countWords, draftStorageKey, parseLocalDraft, resolveDraft } from '@/lib/drafts';

describe('drafts', () => {
  test('countWords', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('  one  two\nthree ')).toBe(3);
  });
  test('storage key', () => expect(draftStorageKey('abc')).toBe('turnin.draft.abc'));
  test('server wins when nothing unsynced', () => {
    expect(resolveDraft({ text: 's', updatedAt: 100 }, { text: 'l', savedAt: 200, synced: true })).toMatchObject({ source: 'server', text: 's' });
  });
  test('unsynced newer local copy wins', () => {
    expect(resolveDraft({ text: 's', updatedAt: 100 }, { text: 'l', savedAt: 200, synced: false })).toEqual({ text: 'l', source: 'local', needsSync: true });
  });
  test('older local copy loses', () => {
    expect(resolveDraft({ text: 's', updatedAt: 300 }, { text: 'l', savedAt: 200, synced: false }).source).toBe('server');
  });
  test('local only', () => {
    expect(resolveDraft(null, { text: 'l', savedAt: 1, synced: false }).source).toBe('local');
    expect(resolveDraft(null, null).source).toBe('empty');
  });
  test('parseLocalDraft tolerates garbage', () => {
    expect(parseLocalDraft('{bad')).toBeNull();
    expect(parseLocalDraft(null)).toBeNull();
    expect(parseLocalDraft(JSON.stringify({ text: 'a', savedAt: 5 }))).toEqual({ text: 'a', savedAt: 5, synced: false });
  });
});

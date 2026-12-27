import { allowedMemberActions, modLogSentence, removalFor, tombstoneText, validateGroup, validateReason, type ModLogEntry } from '@/lib/modlog';

const e = (o: Partial<ModLogEntry>): ModLogEntry => ({ id: 'x', group_id: 'g', moderator_name: 'Asha Rao', action: 'remove', target_name: 'Dev Patel', reason: 'Spam', created_at: '2026-03-01T10:00:00Z', ...o });

describe('modLogSentence', () => {
  it('names who did what to whom', () => {
    expect(modLogSentence(e({}))).toBe('Asha Rao removed content by Dev Patel');
    expect(modLogSentence(e({ action: 'ban' }))).toBe('Asha Rao banned Dev Patel');
    expect(modLogSentence(e({ action: 'dismiss' }))).toBe('Asha Rao dismissed a report about Dev Patel');
    expect(modLogSentence(e({ action: 'promote', target_name: null }))).toBe('Asha Rao promoted a member');
  });
});

describe('tombstoneText', () => {
  it('shows moderator and reason', () => {
    expect(tombstoneText('Asha Rao', 'Off topic')).toBe('Removed by Asha Rao: Off topic');
    expect(tombstoneText('Asha Rao', '')).toBe('Removed by Asha Rao');
    expect(tombstoneText(null, 'Off topic')).toBe('Removed by a moderator: Off topic');
    expect(tombstoneText(null, null)).toContain('moderation log');
  });
});

describe('removalFor', () => {
  it('finds the exact removal of a post unless it was restored later', () => {
    const log = [
      e({ id: '1', target_ref: 'p1', target_kind: 'post', created_at: '2026-03-01T10:00:00Z' }),
      e({ id: '2', action: 'restore', target_ref: 'p1', created_at: '2026-03-02T10:00:00Z' }),
      e({ id: '3', moderator_name: 'Ira', target_ref: 'p2', created_at: '2026-03-03T10:00:00Z' }),
      e({ id: '4', moderator_name: 'Ira', target_ref: 'p1', created_at: '2026-03-04T10:00:00Z' }),
    ];
    expect(removalFor(log, 'p2')?.id).toBe('3');
    expect(removalFor(log, 'p1')?.id).toBe('4');
    expect(removalFor(log.slice(0, 2), 'p1')).toBeNull();
    expect(removalFor(log, 'other')).toBeNull();
  });
});

describe('validation and permissions', () => {
  it('requires a real reason', () => {
    expect(validateReason('no')).not.toBeNull();
    expect(validateReason('Off topic, rule 2')).toBeNull();
  });
  it('limits who can be moderated', () => {
    expect(allowedMemberActions('member', 'member')).toEqual([]);
    expect(allowedMemberActions('moderator', 'member')).toEqual(['warn', 'ban']);
    expect(allowedMemberActions('moderator', 'moderator')).toEqual([]);
    expect(allowedMemberActions('owner', 'moderator')).toEqual(['warn', 'ban', 'demote']);
    expect(allowedMemberActions('owner', 'member')).toEqual(['warn', 'ban', 'promote']);
    expect(allowedMemberActions('owner', 'owner')).toEqual([]);
    expect(allowedMemberActions('owner', 'member', true)).toEqual(['unban']);
  });
  it('requires rules for a group', () => {
    expect(validateGroup({ name: 'Rust circle', topic: 'Systems', description: 'Weekly study sessions', rules: '' }).rules).toBeDefined();
    expect(validateGroup({ name: 'Rust circle', topic: 'Systems', description: 'Weekly study sessions', rules: 'Be kind. Stay on topic. No cheating.' })).toEqual({});
  });
});

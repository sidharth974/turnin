/** Pure community-moderation helpers: log wording, tombstones, validation. */

export type ModAction = 'remove' | 'restore' | 'warn' | 'ban' | 'unban' | 'dismiss' | 'promote' | 'demote';
export type ReportAction = 'remove' | 'restore' | 'warn' | 'dismiss';
export type MemberAction = 'warn' | 'ban' | 'unban' | 'promote' | 'demote';
export type GroupRole = 'member' | 'moderator' | 'owner';

export const MOD_REASON_MIN = 5;

export type ModLogEntry = { id: string; group_id: string; moderator_name: string; action: ModAction; target_name: string | null; reason: string; created_at: string; target_ref?: string | null; target_kind?: string | null; target_user_id?: string | null };

const VERB: Record<ModAction, string> = {
  remove: 'removed content by',
  restore: 'restored content by',
  warn: 'warned',
  ban: 'banned',
  unban: 'unbanned',
  dismiss: 'dismissed a report about',
  promote: 'promoted',
  demote: 'demoted',
};

export const MOD_ACTION_LABEL: Record<ModAction, string> = { remove: 'Removed', restore: 'Restored', warn: 'Warned', ban: 'Banned', unban: 'Unbanned', dismiss: 'Dismissed', promote: 'Promoted', demote: 'Demoted' };

/** "Asha Rao removed content by Dev Patel": the sentence shown in the public log (reason is shown separately). */
export function modLogSentence(e: Pick<ModLogEntry, 'moderator_name' | 'action' | 'target_name'>): string {
  const target = e.target_name?.trim() || 'a member';
  return `${e.moderator_name} ${VERB[e.action] ?? e.action} ${target}`;
}

/** Tombstone text for removed content. `byName` is the moderator who removed it, when the log tells us. */
export function tombstoneText(byName: string | null | undefined, reason: string | null | undefined): string {
  const who = byName?.trim();
  const why = reason?.trim();
  if (who && why) return `Removed by ${who}: ${why}`;
  if (who) return `Removed by ${who}`;
  if (why) return `Removed by a moderator: ${why}`;
  return 'Removed by a moderator. The reason is in the moderation log.';
}

/**
 * The log entry that removed a specific post/comment: the latest `remove` / `restore` entry whose `target_ref` is the content
 * id; null when it was restored or never removed. Exact: no name matching.
 */
export function removalFor(log: readonly ModLogEntry[], contentId: string): ModLogEntry | null {
  const mine = log.filter((l) => l.target_ref === contentId && (l.action === 'remove' || l.action === 'restore')).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const last = mine[0];
  return last && last.action === 'remove' ? last : null;
}

export function validateReason(reason: string): string | null {
  return reason.trim().length < MOD_REASON_MIN ? `A reason is required (at least ${MOD_REASON_MIN} characters). It is visible to every member in the moderation log.` : null;
}

/** Which member actions the viewer may take on a target. Owners cannot be moderated; moderators cannot touch moderators. */
export function allowedMemberActions(viewer: GroupRole | null, target: GroupRole, banned = false): MemberAction[] {
  if (viewer !== 'owner' && viewer !== 'moderator') return [];
  if (target === 'owner') return [];
  if (viewer === 'moderator' && target === 'moderator') return [];
  if (banned) return ['unban'];
  const out: MemberAction[] = ['warn', 'ban'];
  if (viewer === 'owner') out.push(target === 'moderator' ? 'demote' : 'promote');
  return out;
}

export const canModerate = (role: GroupRole | null | undefined): boolean => role === 'owner' || role === 'moderator';

export const RULES_MIN = 20;
export function validateGroup(i: { name: string; topic: string; description: string; rules: string }): { name?: string; topic?: string; description?: string; rules?: string } {
  const e: { name?: string; topic?: string; description?: string; rules?: string } = {};
  if (i.name.trim().length < 3) e.name = 'Name the group (at least 3 characters).';
  else if (i.name.trim().length > 60) e.name = 'Keep the name under 60 characters.';
  if (i.topic.trim().length < 2) e.topic = 'Pick a topic, such as "Web" or "Algorithms".';
  if (i.description.trim().length < 10) e.description = 'Say what the group is for (at least 10 characters).';
  if (i.rules.trim().length < RULES_MIN) e.rules = `Rules are required (at least ${RULES_MIN} characters). Members see them before joining.`;
  return e;
}

export const MEMBER_ACTION_COPY: Record<MemberAction, { label: string; verb: string; destructive: boolean; detail: string }> = {
  warn: { label: 'Warn member', verb: 'Send warning', destructive: false, detail: 'The member is notified. The warning and your reason appear in the public moderation log.' },
  ban: { label: 'Ban from group', verb: 'Ban member', destructive: true, detail: 'The member loses access to the group. The ban and your reason appear in the public moderation log.' },
  unban: { label: 'Lift ban', verb: 'Unban member', destructive: false, detail: 'The member can join again. This and your reason appear in the public moderation log.' },
  promote: { label: 'Make moderator', verb: 'Promote', destructive: false, detail: 'Moderators can act on reports. This and your reason appear in the public moderation log.' },
  demote: { label: 'Remove as moderator', verb: 'Demote', destructive: true, detail: 'The member becomes a regular member. This and your reason appear in the public moderation log.' },
};

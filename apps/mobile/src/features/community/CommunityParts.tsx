import { Gavel, Lock, Scale, ShieldCheck, Users } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { EmptyState } from '@/components/ui/feedback';
import { TextArea } from '@/components/ui/forms';
import { Row, Section } from '@/components/ui/layout';
import { Badge, Button, HAIRLINE } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Markdownish } from '@/components/ui/markdownish';
import type { GroupRow, ModLogRow } from '@/lib/api/community';
import { dateTimeLabel, plural } from '@/lib/format';
import { MOD_ACTION_LABEL, modLogSentence, MOD_REASON_MIN, validateReason, type GroupRole } from '@/lib/modlog';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** The transparency promise, stated plainly. Shown on the directory, group page and moderation console. */
export function TransparencyNote({ compact }: { compact?: boolean }) {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel="How the community works" style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 16, borderRadius: radius.field, borderWidth: HAIRLINE, borderColor: colors.border }}>
      <ShieldCheck size={16} color={colors.muted} strokeWidth={1.5} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text size={13} weight="medium">
          Real names, written rules, a public moderation log
        </Text>
        <Text variant="meta" color="muted">
          {compact
            ? 'Everyone here uses their real name. Every moderator action is logged with its reason, visible to all members.'
            : 'Everyone here uses their real name. Each group has rules you can read before you join, and every moderator action (removals, warnings, bans) is recorded in a log with the moderator and reason, visible to every member. Community is separate from grading: nothing here affects your marks.'}
        </Text>
      </View>
    </View>
  );
}

export function RoleBadge({ role }: { role: GroupRole }) {
  if (role === 'owner') return <Badge label="Owner" tone="accent" icon={Gavel} />;
  if (role === 'moderator') return <Badge label="Moderator" tone="accent" icon={Gavel} />;
  return null;
}

/** One group in a directory list: name, topic, members; a single trailing badge (your role) when you belong. */
export function GroupListItem({ g, onPress }: { g: GroupRow; onPress: () => void }) {
  return (
    <Row
      icon={g.visibility === 'private' ? Lock : Users}
      title={g.name}
      secondary={[g.topic, plural(g.member_count, 'member'), g.description].filter(Boolean).join(' · ')}
      trailing={g.my_role ? <Badge label={g.my_role === 'member' ? 'Joined' : g.my_role === 'owner' ? 'Owner' : 'Moderator'} tone="accent" /> : undefined}
      onPress={onPress}
    />
  );
}

/** The group's rules in a sheet (always one tap away). With `onAgree` it becomes the join confirmation. */
export function RulesSheet({ visible, onClose, group, onAgree, busy }: { visible: boolean; onClose: () => void; group: Pick<GroupRow, 'name' | 'rules'>; onAgree?: () => void; busy?: boolean }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={`Rules of ${group.name}`}>
      <View style={{ gap: 14, padding: 10 }}>
        <Markdownish text={group.rules} />
        <Text variant="caption" color="muted">
          Moderators enforce these rules and every action they take is written to the public moderation log with a reason.
        </Text>
        {onAgree ? <Button label="I agree, join the group" full loading={busy} onPress={onAgree} /> : <Button label="Close" variant="secondary" onPress={onClose} />}
      </View>
    </Sheet>
  );
}

/**
 * Asks a moderator for the mandatory reason before an action. The reason is saved in the public log, which the copy says
 * out loud so moderators know their words are visible to every member.
 */
export function ReasonSheet({ visible, onClose, title, description, confirmLabel, destructive, hint, onSubmit }: { visible: boolean; onClose: () => void; title: string; description?: string; confirmLabel: string; destructive?: boolean; hint?: string; onSubmit: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const err = validateReason(reason);
  const go = async () => {
    setTried(true);
    if (err) return;
    setBusy(true);
    try {
      await onSubmit(reason.trim());
      setReason('');
      setTried(false);
      onClose();
    } catch {
      // the caller shows the error toast; keep the sheet open so the reason is not lost
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={{ gap: 12, padding: 10 }}>
        {description ? (
          <Text variant="meta" color="muted">
            {description}
          </Text>
        ) : null}
        <TextArea label="Reason" required minLines={3} value={reason} onChangeText={setReason} maxLength={500} placeholder="Say plainly what happened and which rule applies." error={tried ? err : null} hint={hint ?? `Required, at least ${MOD_REASON_MIN} characters. Shown to all members in the moderation log.`} />
        <Button label={confirmLabel} variant={destructive ? 'danger' : 'primary'} full loading={busy} onPress={() => void go()} />
      </View>
    </Sheet>
  );
}

/** The public moderation log: who (moderator), what, target, reason, when. */
export function ModLogList({ entries }: { entries: ModLogRow[] }) {
  if (entries.length === 0) {
    return <EmptyState compact icon={Scale} title="No moderation actions yet" message="When a moderator removes content, warns or bans someone, it is recorded here with their name and reason." />;
  }
  return (
    <Section>
      {entries.map((e) => (
        <Row
          key={e.id}
          icon={Gavel}
          title={modLogSentence(e)}
          secondary={`"${e.reason}" · ${dateTimeLabel(e.created_at)}`}
          trailing={<Badge label={MOD_ACTION_LABEL[e.action]} tone={e.action === 'ban' || e.action === 'remove' ? 'danger' : e.action === 'warn' ? 'warn' : 'neutral'} />}
        />
      ))}
    </Section>
  );
}

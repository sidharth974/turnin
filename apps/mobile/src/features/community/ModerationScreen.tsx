import { useLocalSearchParams } from 'expo-router';
import { Check, EyeOff, Flag, Undo2, X, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { Segmented } from '@/components/ui/forms';
import { Row, ScreenScaffold, Section } from '@/components/ui/layout';
import { Badge, Card } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { ModLogList, ReasonSheet, RoleBadge, TransparencyNote } from '@/features/community/CommunityParts';
import { MemberActionSheets } from '@/features/community/MemberActions';
import { useGroup, useGroupMembers, useGroupPosts, useModerate, useModLog, useReports, type GroupMemberRow, type ReportRow } from '@/lib/api/community';
import { errorMessage } from '@/lib/errors';
import { dateTimeLabel, plural } from '@/lib/format';
import { allowedMemberActions, canModerate, type ReportAction } from '@/lib/modlog';
import { useProfile } from '@/providers/profile-provider';
import { useToast } from '@/providers/toast-provider';

const ACTIONS: { action: ReportAction; label: string; subtitle: string; icon: typeof Check; destructive?: boolean; verb: string }[] = [
  { action: 'remove', label: 'Remove the content', subtitle: 'Replaced by a "Removed by you: reason" notice for everyone', icon: EyeOff, destructive: true, verb: 'Remove content' },
  { action: 'warn', label: 'Warn the author', subtitle: 'Content stays; the author is notified', icon: TriangleAlert, verb: 'Send warning' },
  { action: 'dismiss', label: 'Dismiss the report', subtitle: 'No rule was broken', icon: X, verb: 'Dismiss report' },
  { action: 'restore', label: 'Restore removed content', subtitle: 'Undo an earlier removal', icon: Undo2, verb: 'Restore content' },
];

/** `/group/[id]/moderation`: reports queue (remove / restore / warn / dismiss) and member actions. Every action needs a reason and lands in the public log. */
export function ModerationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const { me } = useProfile();
  const g = useGroup(id);
  const role = g.data?.my_role ?? null;
  const mod = canModerate(role);
  const reports = useReports(id, mod);
  const posts = useGroupPosts(id);
  const members = useGroupMembers(id);
  const log = useModLog(id);
  const moderate = useModerate();
  const [tab, setTab] = useState<'reports' | 'members' | 'log'>('reports');
  const [scope, setScope] = useState<'open' | 'done'>('open');
  const [picked, setPicked] = useState<ReportRow | null>(null);
  const [action, setAction] = useState<(typeof ACTIONS)[number] | null>(null);
  const [target, setTarget] = useState<GroupMemberRow | null>(null);

  const rows = (reports.data ?? []).filter((r) => (scope === 'open' ? r.status === 'open' : r.status !== 'open'));
  const preview = (r: ReportRow) => {
    if (r.kind === 'post') {
      const p = posts.data?.find((x) => x.id === r.ref_id);
      return p ? `${p.author_name}: ${p.removed ? '(removed)' : p.title}` : 'Post';
    }
    return 'Comment';
  };
  const refresh = () => {
    void reports.refetch();
    void members.refetch();
    void log.refetch();
  };

  if (g.isLoading) {
    return (
      <ScreenScaffold title="Moderation" back width="reading">
        <SkeletonRows count={3} />
      </ScreenScaffold>
    );
  }
  if (!g.data || !mod) {
    return (
      <ScreenScaffold title="Moderation" back width="reading">
        <EmptyState icon={EyeOff} title="Moderators only" message="Only the owner and moderators of this group can open the console." />
      </ScreenScaffold>
    );
  }

  let body;
  if (tab === 'reports') {
    if (reports.isLoading) body = <SkeletonRows count={3} />;
    else if (reports.isError && !reports.data) body = <ErrorState error={reports.error} onRetry={() => void reports.refetch()} />;
    else if (rows.length === 0) body = <EmptyState compact icon={Flag} title={scope === 'open' ? 'No open reports' : 'No handled reports'} message={scope === 'open' ? 'Reported posts and comments show up here.' : 'Reports you actioned or dismissed are kept here.'} />;
    else {
      body = (
        <Section>
          {rows.map((r) => (
            <Row
              key={r.id}
              icon={Flag}
              title={preview(r)}
              secondary={`Reported by ${r.reporter_name}: "${r.reason}" · ${dateTimeLabel(r.created_at)}`}
              trailing={<Badge label={r.status === 'open' ? 'Open' : r.status === 'actioned' ? 'Actioned' : 'Dismissed'} tone={r.status === 'open' ? 'warn' : 'neutral'} />}
              onPress={r.status === 'open' ? () => setPicked(r) : undefined}
            />
          ))}
        </Section>
      );
    }
  } else if (tab === 'members') {
    if (members.isLoading) body = <SkeletonRows count={4} />;
    else {
      body = (
        <Section>
          {(members.data ?? []).map((m) => (
            <Row
              key={m.user_id}
              avatar={{ name: m.full_name, code: m.avatar_code }}
              title={m.user_id === me?.id ? `${m.full_name} (you)` : m.full_name}
              secondary={m.is_banned ? (m.banned_reason ? `Banned: ${m.banned_reason}` : 'Banned') : dateTimeLabel(m.joined_at)}
              trailing={m.is_banned ? <Badge label="Banned" tone="danger" /> : <RoleBadge role={m.role} />}
              onPress={allowedMemberActions(role, m.role, m.is_banned).length > 0 ? () => setTarget(m) : undefined}
            />
          ))}
        </Section>
      );
    }
  } else body = <ModLogList entries={log.data ?? []} />;

  return (
    <ScreenScaffold title="Moderation" subtitle={g.data.name} back width="reading" onRefresh={refresh} refreshing={reports.isRefetching && !reports.isLoading}>
      <TransparencyNote compact />
      <Segmented value={tab} onChange={setTab} accessibilityLabel="Console" options={[{ value: 'reports', label: `Reports${reports.data ? ` (${reports.data.filter((r) => r.status === 'open').length})` : ''}` }, { value: 'members', label: 'Members' }, { value: 'log', label: 'Public log' }]} />
      {tab === 'reports' ? <Segmented value={scope} onChange={setScope} accessibilityLabel="Reports" options={[{ value: 'open', label: 'Open' }, { value: 'done', label: 'Handled' }]} /> : null}
      {body}
      {tab === 'reports' ? (
        <Card>
          <Text variant="caption" color="muted">
            {plural((reports.data ?? []).length, 'report')} in total. Each action asks for a reason that every member can read in the log.
          </Text>
        </Card>
      ) : null}
      <Sheet visible={!!picked && !action} onClose={() => setPicked(null)} title="Handle this report">
        {picked ? (
          <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
            <Text variant="meta" color="muted">
              {preview(picked)} · reported by {picked.reporter_name}: &quot;{picked.reason}&quot;
            </Text>
          </View>
        ) : null}
        {ACTIONS.map((a) => (
          <SheetAction key={a.action} label={a.label} subtitle={a.subtitle} icon={a.icon} danger={a.destructive} onPress={() => setAction(a)} />
        ))}
      </Sheet>
      <ReasonSheet
        visible={!!picked && !!action}
        onClose={() => {
          setAction(null);
          setPicked(null);
        }}
        title={action?.label ?? ''}
        description="Your name, the action and this reason are written to the public moderation log."
        confirmLabel={action?.verb ?? 'Confirm'}
        destructive={action?.destructive}
        onSubmit={async (reason) => {
          if (!picked || !action) return;
          try {
            await moderate.mutateAsync({ reportId: picked.id, action: action.action, reason });
            toast.success('Done. It is recorded in the moderation log.');
            setAction(null);
            setPicked(null);
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
      <MemberActionSheets groupId={g.data.id} viewerRole={role} target={target} banned={!!target?.is_banned} onClose={() => setTarget(null)} />
    </ScreenScaffold>
  );
}

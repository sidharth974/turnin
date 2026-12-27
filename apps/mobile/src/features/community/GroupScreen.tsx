import { useLocalSearchParams, useRouter } from 'expo-router';
import { LogOut, PenSquare, ScrollText, Shield, Users } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { FilePickerRow } from '@/components/ui/file-picker-row';
import { Segmented, TextArea, TextField } from '@/components/ui/forms';
import { Row, ScreenScaffold, Section } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { Badge, Button, Divider, IconButton } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { MemberActionSheets } from '@/features/community/MemberActions';
import { ModLogList, RoleBadge, RulesSheet, TransparencyNote } from '@/features/community/CommunityParts';
import { PostCard } from '@/features/community/PostCard';
import { useCreateGroupPost, useGroup, useGroupMembers, useGroupPosts, useJoinGroup, useLeaveGroup, useModLog, type GroupMemberRow } from '@/lib/api/community';
import { useAttachmentUploader } from '@/lib/api/uploads';
import { errorMessage } from '@/lib/errors';
import { dateTimeLabel, plural } from '@/lib/format';
import { allowedMemberActions, canModerate } from '@/lib/modlog';
import { useProfile } from '@/providers/profile-provider';
import { useToast } from '@/providers/toast-provider';

type Tab = 'posts' | 'members' | 'log';

function ComposeSheet({ visible, onClose, groupId }: { visible: boolean; onClose: () => void; groupId: string }) {
  const toast = useToast();
  const create = useCreateGroupPost(groupId);
  const up = useAttachmentUploader({ scope: 'group', ref: groupId });
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tried, setTried] = useState(false);
  const ok = title.trim().length >= 3 && body.trim().length >= 3;
  const post = async () => {
    setTried(true);
    if (!ok || up.busy) return;
    try {
      await create.mutateAsync({ title, body, attachmentIds: up.ids });
      setTitle('');
      setBody('');
      up.reset();
      setTried(false);
      toast.success('Posted');
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="New post">
      <View style={{ gap: 12, padding: 10 }}>
        <TextField label="Title" required value={title} onChangeText={setTitle} maxLength={140} placeholder="What do you want to share or ask?" error={tried && title.trim().length < 3 ? 'Add a short title.' : null} />
        <TextArea label="Post" required minLines={5} value={body} onChangeText={setBody} maxLength={10000} placeholder="Details, code, links. Posted under your real name." error={tried && body.trim().length < 3 ? 'Write something for the group.' : null} />
        <FilePickerRow items={up.items} onPick={up.add} onRemove={up.remove} />
        <Button label="Post to the group" full loading={create.isPending} disabled={up.busy} onPress={() => void post()} />
      </View>
    </Sheet>
  );
}

/** `/group/[id]`: header with join/leave and rules, posts feed, members (real names), and the public moderation log. */
export function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { me } = useProfile();
  const g = useGroup(id);
  const posts = useGroupPosts(id);
  const members = useGroupMembers(id);
  const log = useModLog(id);
  const join = useJoinGroup();
  const leave = useLeaveGroup();
  const [tab, setTab] = useState<Tab>('posts');
  const [rules, setRules] = useState(false);
  const [joining, setJoining] = useState(false);
  const [compose, setCompose] = useState(false);
  const [target, setTarget] = useState<GroupMemberRow | null>(null);

  const group = g.data;
  const role = group?.my_role ?? null;
  const isMember = !!role;
  const mod = canModerate(role);
  const refresh = () => {
    void g.refetch();
    void posts.refetch();
    void members.refetch();
    void log.refetch();
  };

  const doJoin = async () => {
    try {
      await join.mutateAsync(id);
      setJoining(false);
      toast.success('You joined the group');
    } catch (e) {
      setJoining(false);
      toast.error(errorMessage(e));
    }
  };
  const doLeave = async () => {
    if (!group || !(await confirm(`Leave ${group.name}?`, 'You can join again later.', { confirmLabel: 'Leave', destructive: true }))) return;
    try {
      await leave.mutateAsync(id);
      toast.success('You left the group');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (g.isLoading) {
    return (
      <ScreenScaffold title="Group" back width="narrow">
        <SkeletonRows count={4} />
      </ScreenScaffold>
    );
  }
  if (g.isError && !group) {
    return (
      <ScreenScaffold title="Group" back width="narrow">
        <ErrorState error={g.error} onRetry={() => void g.refetch()} />
      </ScreenScaffold>
    );
  }
  if (!group) {
    return (
      <ScreenScaffold title="Group" back width="narrow">
        <EmptyState icon={Users} title="Group not found" message="It may be private or no longer exists." action={<Button label="Browse groups" variant="secondary" onPress={() => router.replace('/student/community')} />} />
      </ScreenScaffold>
    );
  }

  let body;
  if (tab === 'posts') {
    if (posts.isLoading) body = <SkeletonRows count={3} />;
    else if (posts.isError && !posts.data) body = <ErrorState error={posts.error} onRetry={() => void posts.refetch()} />;
    else if ((posts.data?.length ?? 0) === 0) body = <EmptyState compact icon={PenSquare} title="No posts yet" message={isMember ? 'Start the conversation.' : 'Join the group to post.'} action={isMember ? <Button label="Write a post" onPress={() => setCompose(true)} /> : undefined} />;
    else {
      body = (
        <View>
          {posts.data!.map((p, i) => (
            <FadeRise key={p.id} index={i}>
              {i > 0 ? <Divider /> : null}
              <PostCard post={p} groupId={group.id} meId={me?.id} isMember={isMember} log={log.data ?? []} />
            </FadeRise>
          ))}
        </View>
      );
    }
  } else if (tab === 'members') {
    if (members.isLoading) body = <SkeletonRows count={4} />;
    else if (members.isError && !members.data) body = <ErrorState error={members.error} onRetry={() => void members.refetch()} />;
    else {
      body = (
        <Section footer="Everyone appears under their real name.">
          {(members.data ?? []).map((m) => {
            const can = allowedMemberActions(role, m.role, m.is_banned).length > 0;
            return (
              <Row
                key={m.user_id}
                avatar={{ name: m.full_name, code: m.avatar_code }}
                title={m.user_id === me?.id ? `${m.full_name} (you)` : m.full_name}
                secondary={m.is_banned ? (m.banned_reason ? `Banned: ${m.banned_reason}` : 'Banned') : `Joined ${dateTimeLabel(m.joined_at)}`}
                trailing={m.is_banned ? <Badge label="Banned" tone="danger" /> : <RoleBadge role={m.role} />}
                onPress={mod && can ? () => setTarget(m) : undefined}
              />
            );
          })}
        </Section>
      );
    }
  } else if (log.isLoading) body = <SkeletonRows count={3} />;
  else if (log.isError && !log.data) body = <ErrorState error={log.error} onRetry={() => void log.refetch()} />;
  else body = <ModLogList entries={log.data ?? []} />;

  return (
    <ScreenScaffold
      title={group.name}
      subtitle={[group.topic, plural(group.member_count, 'member')].filter(Boolean).join(' · ')}
      back
      width="narrow"
      onRefresh={refresh}
      refreshing={(posts.isRefetching || g.isRefetching) && !posts.isLoading}
      right={
        <>
          <IconButton icon={ScrollText} label="Group rules" onPress={() => setRules(true)} />
          {mod ? <IconButton icon={Shield} label="Moderation console" onPress={() => router.push({ pathname: '/group/[id]/moderation', params: { id: group.id } })} /> : null}
        </>
      }>
      <View style={{ gap: 12 }}>
        <Text variant="body" color="text2">
          {group.description}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          {isMember ? (
            <>
              <Button label="Write a post" icon={PenSquare} onPress={() => setCompose(true)} />
              {role !== 'owner' ? <Button label="Leave" icon={LogOut} variant="ghost" loading={leave.isPending} onPress={() => void doLeave()} /> : null}
            </>
          ) : (
            <Button label="Join group" icon={Users} onPress={() => setJoining(true)} />
          )}
          <Button label="Read the rules" variant="secondary" icon={ScrollText} onPress={() => setRules(true)} />
        </View>
      </View>
      <TransparencyNote compact />
      <Segmented value={tab} onChange={setTab} accessibilityLabel="Group sections" options={[{ value: 'posts', label: 'Posts' }, { value: 'members', label: 'Members' }, { value: 'log', label: 'Moderation log' }]} />
      {body}
      <RulesSheet visible={rules} onClose={() => setRules(false)} group={group} />
      <RulesSheet visible={joining} onClose={() => setJoining(false)} group={group} onAgree={() => void doJoin()} busy={join.isPending} />
      <ComposeSheet visible={compose} onClose={() => setCompose(false)} groupId={group.id} />
      <MemberActionSheets groupId={group.id} viewerRole={role} target={target} banned={!!target?.is_banned} onClose={() => setTarget(null)} />
    </ScreenScaffold>
  );
}

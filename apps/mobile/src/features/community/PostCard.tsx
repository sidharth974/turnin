import { Flag, Heart, MessageCircle, Send, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AttachmentList } from '@/components/attachment-list';
import { Avatar } from '@/components/ui/avatar';
import { TextField } from '@/components/ui/forms';
import { Markdownish } from '@/components/ui/markdownish';
import { Card, IconButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { ReasonSheet } from '@/features/community/CommunityParts';
import { useCommentOnPost, useLikePost, usePostComments, useReportContent, type GroupCommentRow, type GroupPostRow, type ModLogRow } from '@/lib/api/community';
import { errorMessage } from '@/lib/errors';
import { relativeTime } from '@/lib/format';
import { removalFor, tombstoneText } from '@/lib/modlog';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius, TOUCH, withAlpha } from '@/theme/tokens';

function Tombstone({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="text" style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: radius.field, backgroundColor: withAlpha(colors.danger, 0.08) }}>
      <Trash2 size={16} color={colors.danger} strokeWidth={1.9} />
      <Text variant="meta" color="text2" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}

function CommentItem({ c, log, mine, onReport }: { c: GroupCommentRow; log: ModLogRow[]; mine: boolean; onReport: () => void }) {
  const r = c.removed ? removalFor(log, c.id) : null;
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <Avatar name={c.author_name} code={c.avatar_code} size={28} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text size={13} weight="semibold">
          {mine ? 'You' : c.author_name} <Text variant="caption" color="muted">{relativeTime(c.created_at)}</Text>
        </Text>
        {c.removed ? <Tombstone text={tombstoneText(r?.moderator_name, r?.reason)} /> : <Text variant="body">{c.body}</Text>}
      </View>
      {!c.removed && !mine ? <IconButton icon={Flag} label={`Report comment by ${c.author_name}`} size={16} onPress={onReport} /> : null}
    </View>
  );
}

/** A group post: real author name, body, attachments, like / comments / report, or a "Removed by <moderator>: <reason>" tombstone. */
export function PostCard({ post, groupId, meId, isMember, log }: { post: GroupPostRow; groupId: string; meId: string | undefined; isMember: boolean; log: ModLogRow[] }) {
  const { colors } = useTheme();
  const toast = useToast();
  const like = useLikePost(groupId);
  const report = useReportContent();
  const comment = useCommentOnPost();
  const [open, setOpen] = useState(false);
  const comments = usePostComments(post.id, open);
  const [draft, setDraft] = useState('');
  const [reporting, setReporting] = useState<{ kind: 'post' | 'comment'; ref: string } | null>(null);
  const mine = post.author_id === meId;
  const removal = post.removed ? removalFor(log, post.id) : null;

  const send = async () => {
    if (!draft.trim()) return;
    try {
      await comment.mutateAsync({ postId: post.id, body: draft });
      setDraft('');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Card style={{ gap: 10, paddingVertical: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar name={post.author_name} code={post.avatar_code} size={36} />
        <View style={{ flex: 1 }}>
          <Text size={14} weight="semibold" numberOfLines={1}>
            {mine ? 'You' : post.author_name}
          </Text>
          <Text variant="caption" color="muted">
            {relativeTime(post.created_at)}
          </Text>
        </View>
        {!post.removed && !mine && isMember ? <IconButton icon={Flag} label={`Report post by ${post.author_name}`} size={18} onPress={() => setReporting({ kind: 'post', ref: post.id })} /> : null}
      </View>
      {post.removed ? (
        <Tombstone text={tombstoneText(removal?.moderator_name, removal?.reason)} />
      ) : (
        <>
          <Text variant="rowTitle" accessibilityRole="header">
            {post.title}
          </Text>
          {post.body ? <Markdownish text={post.body} /> : null}
          <AttachmentList items={post.attachments} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={post.i_liked ? `Unlike, ${post.like_count} likes` : `Like, ${post.like_count} likes`}
              accessibilityState={{ selected: post.i_liked, disabled: !isMember }}
              disabled={!isMember}
              onPress={() => like.mutate({ postId: post.id, on: !post.i_liked }, { onError: (e) => toast.error(errorMessage(e)) })}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TOUCH, paddingHorizontal: 12, marginLeft: -12, borderRadius: radius.pill, backgroundColor: pressed ? colors.surface2 : 'transparent' })}>
              <Heart size={18} color={post.i_liked ? colors.danger : colors.muted} fill={post.i_liked ? colors.danger : 'none'} strokeWidth={1.9} />
              <Text size={13} color={post.i_liked ? 'danger' : 'muted'} weight={post.i_liked ? 'semibold' : 'regular'}>
                {post.like_count}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${open ? 'Hide' : 'Show'} comments, ${post.comment_count}`}
              accessibilityState={{ expanded: open }}
              onPress={() => setOpen((o) => !o)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TOUCH, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: pressed ? colors.surface2 : 'transparent' })}>
              <MessageCircle size={18} color={open ? colors.accentInk : colors.muted} strokeWidth={1.9} />
              <Text size={13} color={open ? 'accentInk' : 'muted'}>
                {post.comment_count}
              </Text>
            </Pressable>
          </View>
          {open ? (
            <View style={{ gap: 12, paddingTop: 4 }}>
              {comments.isLoading ? (
                <Text variant="caption" color="muted">
                  Loading comments
                </Text>
              ) : comments.isError ? (
                <Text variant="caption" color="danger" accessibilityRole="alert">
                  Could not load comments.
                </Text>
              ) : (comments.data ?? []).length === 0 ? (
                <Text variant="caption" color="muted">
                  No comments yet.
                </Text>
              ) : (
                comments.data!.map((c) => <CommentItem key={c.id} c={c} log={log} mine={c.author_id === meId} onReport={() => setReporting({ kind: 'comment', ref: c.id })} />)
              )}
              {isMember ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TextField style={{ flex: 1 }} value={draft} onChangeText={setDraft} placeholder="Add a comment" maxLength={2000} onSubmitEditing={() => void send()} returnKeyType="send" accessibilityLabel="Comment" />
                  <IconButton icon={Send} label="Send comment" disabled={!draft.trim() || comment.isPending} onPress={() => void send()} />
                </View>
              ) : (
                <Text variant="caption" color="muted">
                  Join the group to comment.
                </Text>
              )}
            </View>
          ) : null}
        </>
      )}
      <ReasonSheet
        visible={!!reporting}
        onClose={() => setReporting(null)}
        title={reporting?.kind === 'comment' ? 'Report this comment' : 'Report this post'}
        description="Moderators of this group review reports. They see your name; the author does not."
        confirmLabel="Send report"
        hint="Required, at least 5 characters. Only moderators can read report reasons."
        onSubmit={async (reason) => {
          if (!reporting) return;
          try {
            await report.mutateAsync({ kind: reporting.kind, ref: reporting.ref, reason });
            toast.success('Report sent to the moderators');
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
    </Card>
  );
}

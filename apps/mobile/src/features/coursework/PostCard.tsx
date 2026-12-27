import { CalendarClock, ExternalLink, FileText, Megaphone, MapPin } from 'lucide-react-native';
import { Fragment } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';

import { Markdownish } from '@/components/ui/markdownish';
import { Divider } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { AttachmentList } from '@/features/coursework/AttachmentList';
import type { PostRow } from '@/lib/api/posts';
import { dateTimeLabel, relativeTime } from '@/lib/format';
import { safeHref } from '@/lib/markdownish';
import { useTheme } from '@/theme/theme-provider';

const ICON = { announcement: Megaphone, note: FileText, schedule: CalendarClock } as const;
const LABEL = { announcement: 'Announcement', note: 'Note', schedule: 'Class' } as const;

/** One stream entry (announcement / note / schedule), flat on the page. `actions` slot is for the professor's edit control. */
export function PostCard({ post, actions }: { post: PostRow; actions?: React.ReactNode }) {
  const { colors } = useTheme();
  const Icon = ICON[post.kind];
  const href = post.link ? safeHref(post.link) : null;
  return (
    <View style={{ paddingVertical: 20, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="section" accessibilityRole="header">
            {post.title}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon size={14} color={colors.muted} strokeWidth={1.5} />
            <Text variant="caption" color="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
              {post.pinned ? 'Pinned · ' : ''}
              {LABEL[post.kind]} · {post.author_name} · {relativeTime(post.created_at)}
            </Text>
          </View>
        </View>
        {actions}
      </View>
      {post.kind === 'schedule' && post.starts_at ? (
        <View style={{ gap: 4 }}>
          <Text size={14} weight="medium">
            {dateTimeLabel(post.starts_at)}
            {post.ends_at ? ` to ${dateTimeLabel(post.ends_at)}` : ''}
          </Text>
          {post.location ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MapPin size={14} color={colors.muted} strokeWidth={1.5} />
              <Text variant="meta" color="muted">
                {post.location}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <Markdownish text={post.body} />
      {href ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Open link ${post.link}`}
          onPress={() => (Platform.OS === 'web' ? window.open(href, '_blank', 'noopener,noreferrer') : void Linking.openURL(href))}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 }}>
          <ExternalLink size={14} color={colors.link} strokeWidth={1.5} />
          <Text size={14} weight="medium" numberOfLines={1} style={{ flex: 1, color: colors.link }}>
            {post.link}
          </Text>
        </Pressable>
      ) : null}
      <AttachmentList items={post.attachments} />
    </View>
  );
}

/** Posts separated by hairlines. */
export function PostList({ posts, renderActions }: { posts: PostRow[]; renderActions?: (p: PostRow) => React.ReactNode }) {
  return (
    <View>
      {posts.map((p, i) => (
        <Fragment key={p.id}>
          {i > 0 ? <Divider /> : null}
          <PostCard post={p} actions={renderActions?.(p)} />
        </Fragment>
      ))}
    </View>
  );
}

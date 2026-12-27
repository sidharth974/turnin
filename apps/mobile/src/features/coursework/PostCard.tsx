import { CalendarClock, ExternalLink, FileText, Megaphone, MapPin, Pin } from 'lucide-react-native';
import { Linking, Platform, Pressable, View } from 'react-native';

import { Markdownish } from '@/components/ui/markdownish';
import { Badge } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { AttachmentList } from '@/features/coursework/AttachmentList';
import type { PostRow } from '@/lib/api/posts';
import { dateTimeLabel, relativeTime } from '@/lib/format';
import { safeHref } from '@/lib/markdownish';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

const ICON = { announcement: Megaphone, note: FileText, schedule: CalendarClock } as const;
const LABEL = { announcement: 'Announcement', note: 'Note', schedule: 'Class' } as const;

/** One stream entry (announcement / note / schedule) with attachments. `actions` slot is for the professor's edit control. */
export function PostCard({ post, actions }: { post: PostRow; actions?: React.ReactNode }) {
  const { colors } = useTheme();
  const Icon = ICON[post.kind];
  const href = post.link ? safeHref(post.link) : null;
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={18} color={colors.text2} strokeWidth={1.8} />
        </View>
        <View style={{ flex: 1 }}>
          <Text size={15.5} weight="semibold" accessibilityRole="header">
            {post.title}
          </Text>
          <Text variant="caption" color="muted">
            {LABEL[post.kind]} · {post.author_name} · {relativeTime(post.created_at)}
          </Text>
        </View>
        {post.pinned ? <Badge label="Pinned" icon={Pin} /> : null}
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
              <MapPin size={14} color={colors.muted} strokeWidth={1.8} />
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
          <ExternalLink size={15} color={colors.accentInk} strokeWidth={1.9} />
          <Text size={14} weight="medium" color="accentInk" numberOfLines={1} style={{ flex: 1 }}>
            {post.link}
          </Text>
        </Pressable>
      ) : null}
      <AttachmentList items={post.attachments} />
    </View>
  );
}

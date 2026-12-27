import { useRouter } from 'expo-router';
import { Award, Bell, BellOff, BookOpen, CalendarClock, CheckCheck, CircleHelp, Scale, Settings2, Users, type LucideIcon } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { Segmented } from '@/components/ui/forms';
import { ScreenScaffold, Section } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { IconButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { NotificationSettingsSheet } from '@/features/notifications/NotificationSettingsSheet';
import { useMarkNotificationsRead, useNotifications, type NotificationRow } from '@/lib/api/notifications';
import { submissionForRegrade } from '@/lib/api/regrades';
import { errorMessage } from '@/lib/errors';
import { routeForRef } from '@/lib/links';
import { categoryFor, groupByDay, unreadCount, type NotifCategory } from '@/lib/notifications';
import { relativeTime } from '@/lib/format';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius, withAlpha } from '@/theme/tokens';

const ICONS: Record<NotifCategory, LucideIcon> = { deadlines: CalendarClock, grades: Award, doubts: CircleHelp, regrades: Scale, course: BookOpen, community: Users, other: Bell };

function NotificationRowItem({ n, onPress }: { n: NotificationRow; onPress: () => void }) {
  const { colors } = useTheme();
  const Icon = ICONS[categoryFor(n.kind, n.ref?.type)];
  const unread = !n.read_at;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${n.title}${n.body ? `. ${n.body}` : ''}. ${relativeTime(n.created_at)}`}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: pressed || hovered ? colors.surface2 : unread ? withAlpha(colors.accent, 0.06) : 'transparent' })}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: unread ? colors.accentSoft : colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={19} color={unread ? colors.accentInk : colors.text2} strokeWidth={1.8} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text size={15} weight={unread ? 'semibold' : 'regular'} numberOfLines={2}>
          {n.title}
        </Text>
        {n.body ? (
          <Text variant="meta" color="muted" numberOfLines={2}>
            {n.body}
          </Text>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6, minWidth: 44 }}>
        <Text variant="caption" color="muted">
          {relativeTime(n.created_at)}
        </Text>
        {unread ? <View accessibilityLabel="Unread" style={{ width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.accent }} /> : <View style={{ height: 10 }} />}
      </View>
    </Pressable>
  );
}

/**
 * `/notifications`: the inbox grouped by day. Unread items are tinted with a dot; tapping marks the item read and opens
 * the thing it refers to (`routeForRef`). "Mark all read" and per-category push toggles live in the app bar.
 */
export function NotificationsScreen() {
  const router = useRouter();
  const toast = useToast();
  const q = useNotifications();
  const mark = useMarkNotificationsRead();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [settings, setSettings] = useState(false);

  const all = q.data;
  const unread = all ? unreadCount(all) : 0;
  const groups = useMemo(() => groupByDay((all ?? []).filter((n) => filter === 'all' || !n.read_at)), [all, filter]);

  const open = (n: NotificationRow) => {
    if (!n.read_at) mark.mutate([n.id], { onError: (e) => toast.error(errorMessage(e)) });
    if (n.ref?.type === 'regrade' && n.ref.id) {
      // The ref id is a regrade request id; resolve its submission for the detail screen.
      void submissionForRegrade(n.ref.id)
        .then((sid) => router.push(sid ? { pathname: '/regrade/[submissionId]', params: { submissionId: sid } } : '/regrades'))
        .catch(() => router.push('/regrades'));
      return;
    }
    const href = routeForRef(n.ref);
    if (href) router.push(href);
  };
  const markAll = () => mark.mutate(undefined, { onSuccess: () => toast.success('All caught up'), onError: (e) => toast.error(errorMessage(e)) });

  let body;
  if (q.isLoading) body = <SkeletonRows count={6} />;
  else if (q.isError && !all) body = <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  else if ((all?.length ?? 0) === 0) body = <EmptyState icon={BellOff} title="You are all caught up" message="Deadline reminders, published grades, replies to your doubts and regrade decisions show up here." />;
  else if (groups.length === 0) body = <EmptyState compact icon={CheckCheck} title="Nothing unread" message="Every notification has been read." />;
  else {
    body = (
      <View style={{ gap: 18 }}>
        {groups.map((g, gi) => (
          <FadeRise key={g.key} index={gi}>
            <Section title={g.label}>
              {g.items.map((n) => (
                <NotificationRowItem key={n.id} n={n} onPress={() => open(n)} />
              ))}
            </Section>
          </FadeRise>
        ))}
      </View>
    );
  }

  return (
    <ScreenScaffold
      title="Notifications"
      subtitle={unread > 0 ? `${unread} unread` : undefined}
      back
      width="reading"
      onRefresh={() => void q.refetch()}
      refreshing={q.isRefetching && !q.isLoading}
      right={
        <>
          <IconButton icon={CheckCheck} label="Mark all as read" disabled={unread === 0 || mark.isPending} onPress={markAll} />
          <IconButton icon={Settings2} label="Notification settings" onPress={() => setSettings(true)} />
        </>
      }>
      {(all?.length ?? 0) > 0 ? <Segmented value={filter} onChange={setFilter} accessibilityLabel="Show" options={[{ value: 'all', label: 'All' }, { value: 'unread', label: `Unread${unread ? ` (${unread})` : ''}` }]} /> : null}
      {body}
      <NotificationSettingsSheet visible={settings} onClose={() => setSettings(false)} />
    </ScreenScaffold>
  );
}

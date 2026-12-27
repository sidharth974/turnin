import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { View } from 'react-native';

import { IconButton } from '@/components/ui/primitives';
import { useUnreadCount } from '@/lib/api/badge';
import { useTourTarget } from '@/providers/tour-provider';

/** Bell with unread badge; opens `/notifications`. Shown top-right on narrow tab screens (ScreenScaffold adds it) and in the sidebar on wide. */
export function NotificationBell() {
  const router = useRouter();
  const unread = useUnreadCount();
  const ref = useTourTarget('bell');
  const n = unread.data ?? 0;
  return (
    <View ref={ref} collapsable={false}>
      <IconButton icon={Bell} size={16} label={n > 0 ? `Notifications, ${n} unread` : 'Notifications'} badge={n > 0 ? n : false} onPress={() => router.push('/notifications')} />
    </View>
  );
}

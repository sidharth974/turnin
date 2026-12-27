import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/providers/auth-provider';
import { keys, useRealtimeInvalidate } from '@/lib/query';
import { supabase } from '@/lib/supabase';

/**
 * Unread notification count for the bell badge (cheap `head` count on `v_notifications`).
 * The notifications area owns the inbox itself (`lib/api/notifications.ts`) and should invalidate `keys.unread`
 * after `mark_notifications_read`.
 */
export function useUnreadCount() {
  const { session } = useAuth();
  const uid = session?.user.id;
  useRealtimeInvalidate('notifications', [keys.unread, keys.notifications], { enabled: !!uid, filter: uid ? `user_id=eq.${uid}` : undefined });
  return useQuery({
    queryKey: keys.unread,
    enabled: !!uid,
    refetchInterval: 120_000,
    queryFn: async () => {
      const { count, error } = await supabase.from('v_notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
      if (error) return 0;
      return count ?? 0;
    },
  });
}

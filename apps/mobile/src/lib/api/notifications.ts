import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { readRows, rpc, view } from '@/lib/api/core';
import type { PushPrefs } from '@/lib/notifications';
import type { NotificationsRow, WeeklyRecap } from '@/types/db';
import { DEFAULT_PUSH_PREFS, parsePushPrefs, PUSH_PREFS_KEY } from '@/lib/notifications';
import { keys, useRealtimeInvalidate } from '@/lib/query';
import { useAuth } from '@/providers/auth-provider';

/** `turnin.v_notifications` row. */
export type NotificationRow = NotificationsRow;

/** The inbox, newest first (last 200). Realtime + the bell badge share `keys.notifications`. */
export function useNotifications() {
  const { session } = useAuth();
  const uid = session?.user.id;
  useRealtimeInvalidate('notifications', [keys.notifications], { enabled: !!uid, filter: uid ? `user_id=eq.${uid}` : undefined });
  return useQuery({
    queryKey: [...keys.notifications, 'list'] as const,
    enabled: !!uid,
    queryFn: () => readRows<NotificationRow>(view('v_notifications').order('created_at', { ascending: false }).limit(200)),
  });
}

/** `mark_notifications_read`: pass ids, or nothing to mark everything read. Optimistic. */
export function useMarkNotificationsRead() {
  const qc = useQueryClient();
  const listKey = [...keys.notifications, 'list'] as const;
  return useMutation({
    mutationFn: (ids?: string[]) => rpc<void>('mark_notifications_read', { p_ids: ids && ids.length > 0 ? ids : null }),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: listKey });
      const prev = qc.getQueryData<NotificationRow[]>(listKey);
      const now = new Date().toISOString();
      if (prev) qc.setQueryData<NotificationRow[]>(listKey, prev.map((n) => (!n.read_at && (!ids || ids.length === 0 || ids.includes(n.id)) ? { ...n, read_at: now } : n)));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(listKey, ctx.prev);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: keys.notifications });
      void qc.invalidateQueries({ queryKey: keys.unread });
    },
  });
}

/** `weekly_recap()` raw jsonb (parse with `parseWeeklyRecap`). */
export function useWeeklyRecap() {
  return useQuery({
    queryKey: ['weekly-recap'] as const,
    staleTime: 5 * 60_000,
    queryFn: () => rpc<WeeklyRecap>('weekly_recap'),
  });
}

/**
 * Per-category push toggles, stored on this device (AsyncStorage `turnin.push_prefs`): the contract has no server-side
 * preference. They control foreground banners on this device (see `lib/push.ts`).
 */
export function usePushPrefs() {
  const [prefs, setPrefs] = useState<PushPrefs>(DEFAULT_PUSH_PREFS);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(PUSH_PREFS_KEY)
      .then((raw) => {
        if (alive) setPrefs(parsePushPrefs(raw));
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  const set = useCallback((category: keyof PushPrefs, on: boolean) => {
    setPrefs((cur) => {
      const next = { ...cur, [category]: on };
      void AsyncStorage.setItem(PUSH_PREFS_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);
  return { prefs, set, loaded };
}

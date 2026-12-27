import { focusManager, onlineManager, QueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { isRetryable } from '@/lib/errors';
import { DB_SCHEMA, supabase } from '@/lib/supabase';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: (count, e) => count < 2 && isRetryable(e),
    },
    mutations: { retry: 0 },
  },
});

// React Native has no window focus: treat the app coming to the foreground as focus. Web uses the default.
focusManager.setEventListener((handle) => {
  if (Platform.OS === 'web') {
    const on = () => handle(typeof document === 'undefined' || document.visibilityState !== 'hidden');
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', on);
    return () => {
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', on);
    };
  }
  const sub = AppState.addEventListener('change', (state) => handle(state === 'active'));
  return () => sub.remove();
});

// Online status: browsers expose online/offline events; on native supabase calls simply fail and are retried.
onlineManager.setEventListener((setOnline) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }
  return () => {};
});

/**
 * Query keys. Every area adds its keys here (or exports its own from its `lib/api/<area>.ts`, using a unique
 * first element). Invalidate with the broadest key that makes sense, e.g. `keys.courses`.
 */
export const keys = {
  me: (uid: string) => ['me', uid] as const,
  config: ['app-config'] as const,
  languages: ['languages'] as const,
  courses: ['courses'] as const,
  course: (id: string) => ['courses', id] as const,
  roster: (courseId: string) => ['roster', courseId] as const,
  notifications: ['notifications'] as const,
  unread: ['notifications', 'unread'] as const,
  agenda: ['agenda'] as const,
  myStats: ['my-stats'] as const,
  attachmentUrl: (bucket: string, path: string) => ['attachment-url', bucket, path] as const,
};

/**
 * Invalidate `queryKeys` whenever a row in `turnin.<table>` changes (Supabase Realtime). `filter` is a PostgREST-style
 * filter such as `course_id=eq.<uuid>`. Falls back silently when the table is not published to Realtime or the
 * client lacks SELECT on it; screens must therefore keep pull-to-refresh and focus refetch working.
 */
export function useRealtimeInvalidate(table: string, queryKeys: QueryKey[], opts: { filter?: string; enabled?: boolean } = {}) {
  const { filter, enabled = true } = opts;
  const sig = JSON.stringify(queryKeys);
  useEffect(() => {
    if (!enabled) return;
    const list = JSON.parse(sig) as QueryKey[];
    const channel = supabase
      .channel(`turnin:${table}:${filter ?? 'all'}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: DB_SCHEMA, table, ...(filter ? { filter } : null) }, () => {
        for (const k of list) void queryClient.invalidateQueries({ queryKey: k });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [table, filter, enabled, sig]);
}

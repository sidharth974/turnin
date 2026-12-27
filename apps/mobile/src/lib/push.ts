import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { registerPushToken, unregisterPushToken } from '@/lib/api/profile';
import { routeForRef, type NotificationRef } from '@/lib/links';
import { parsePushPrefs, PUSH_PREFS_KEY, shouldShowPush } from '@/lib/notifications';
import { keys, queryClient } from '@/lib/query';

// expo-notifications is loaded lazily and never on web (its web build only logs warnings).
const supported = Platform.OS !== 'web';
const load = () => import('expo-notifications');

let handlerSet = false;
async function ensureHandler() {
  if (handlerSet || !supported) return;
  handlerSet = true;
  const N = await load();
  N.setNotificationHandler({
    handleNotification: async (n) => {
      // Per-category toggles are stored on the device (Notifications > settings); see lib/notifications.ts.
      const prefs = parsePushPrefs(await AsyncStorage.getItem(PUSH_PREFS_KEY).catch(() => null));
      const show = shouldShowPush(prefs, n.request.content.data as { kind?: unknown; ref?: { type?: string } | null });
      return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: false, shouldSetBadge: false };
    },
  });
}

const projectId = (): string | undefined =>
  (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;

export type PushResult = 'registered' | 'denied' | 'unsupported';

/** Asks for permission (once) and registers this device's Expo push token. No-op on web / simulators / when EAS is not configured. */
export async function registerForPush(): Promise<{ result: PushResult; token?: string }> {
  if (!supported || !Device.isDevice || !projectId()) return { result: 'unsupported' };
  await ensureHandler();
  const N = await load();
  if (Platform.OS === 'android') {
    await N.setNotificationChannelAsync('default', { name: 'Deadlines and updates', importance: N.AndroidImportance.DEFAULT });
  }
  let { status } = await N.getPermissionsAsync();
  if (status !== 'granted') ({ status } = await N.requestPermissionsAsync());
  if (status !== 'granted') return { result: 'denied' };
  const { data: token } = await N.getExpoPushTokenAsync({ projectId: projectId() });
  await registerPushToken(token, Platform.OS);
  return { result: 'registered', token };
}

export async function unregisterPush(): Promise<void> {
  if (!supported || !Device.isDevice || !projectId()) return;
  try {
    const N = await load();
    const { data: token } = await N.getExpoPushTokenAsync({ projectId: projectId() });
    await unregisterPushToken(token);
  } catch {
    // Best effort: stale tokens are pruned server-side when Expo reports them unregistered.
  }
}

/**
 * Native only: tapping a push opens the item it refers to (`routeForRef`), and a push arriving in the foreground
 * refreshes the inbox + bell badge. Mounted once by the root layout for signed-in users.
 */
export function usePushLinks(enabled: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!supported || !enabled) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    void load().then((N) => {
      if (cancelled) return;
      const open = (data: Record<string, unknown> | undefined) => {
        const href = routeForRef(data?.ref as NotificationRef);
        if (href) router.push(href);
        else router.push('/notifications');
      };
      const tap = N.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
      const recv = N.addNotificationReceivedListener(() => {
        void queryClient.invalidateQueries({ queryKey: keys.notifications });
      });
      void N.getLastNotificationResponseAsync().then((r) => r && open(r.notification.request.content.data));
      cleanup = () => {
        tap.remove();
        recv.remove();
      };
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [enabled, router]);
}

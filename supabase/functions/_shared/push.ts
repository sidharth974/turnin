export interface PushNotification {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string | null;
  ref: unknown;
}

export interface ExpoMessage {
  to: string;
  title: string;
  body?: string;
  data: Record<string, unknown>;
  sound: 'default';
  priority: 'high';
  channelId: 'default';
  ttl: number;
}

const isExpoToken = (t: string) => /^(Expo|Exponent)PushToken\[[^\]]+\]$/.test(t);

/** One message per (notification, device token). Invalid tokens are skipped; payloads stay far below Expo's 4 KB limit. */
export function buildMessages(notifications: PushNotification[], tokensByUser: Map<string, string[]>): Array<{ notificationId: string; message: ExpoMessage }> {
  const out: Array<{ notificationId: string; message: ExpoMessage }> = [];
  for (const n of notifications) {
    for (const token of tokensByUser.get(n.user_id) ?? []) {
      if (!isExpoToken(token)) continue;
      out.push({
        notificationId: n.id,
        message: {
          to: token,
          title: n.title.slice(0, 120),
          ...(n.body ? { body: n.body.slice(0, 240) } : {}),
          data: { notification_id: n.id, kind: n.kind, ref: n.ref ?? {} },
          sound: 'default',
          priority: 'high',
          channelId: 'default',
          ttl: 24 * 3600,
        },
      });
    }
  }
  return out;
}

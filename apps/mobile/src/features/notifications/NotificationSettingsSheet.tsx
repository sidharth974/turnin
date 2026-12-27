import { Platform, View } from 'react-native';

import { Switch } from '@/components/ui/primitives';
import { SidePanel } from '@/components/ui/drawer';
import { Text } from '@/components/ui/text';
import { usePushPrefs } from '@/lib/api/notifications';
import { NOTIF_CATEGORIES } from '@/lib/notifications';

/**
 * Per-category push toggles. The contract has no server-side preference, so they are saved on this device
 * (AsyncStorage `turnin.push_prefs`) and decide whether a push is shown while the app is open (see `lib/push.ts`).
 * The in-app inbox always lists everything.
 */
export function NotificationSettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { prefs, set, loaded } = usePushPrefs();
  return (
    <SidePanel visible={visible} onClose={onClose} title="Push notifications">
      <View style={{ gap: 4, padding: 10 }}>
        {NOTIF_CATEGORIES.map((c) => (
          <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}>
            <View style={{ flex: 1 }}>
              <Text size={14} weight="medium">
                {c.label}
              </Text>
              <Text variant="caption" color="muted">
                {c.hint}
              </Text>
            </View>
            <Switch value={prefs[c.id]} disabled={!loaded} onValueChange={(v) => set(c.id, v)} accessibilityLabel={c.label} />
          </View>
        ))}
        <Text variant="caption" color="muted" style={{ paddingTop: 8 }}>
          {Platform.OS === 'web' ? 'Push notifications are sent to the mobile app. These choices are saved in this browser.' : 'These choices are saved on this device and hide banners while the app is open. Your inbox always lists everything.'}
        </Text>
      </View>
    </SidePanel>
  );
}

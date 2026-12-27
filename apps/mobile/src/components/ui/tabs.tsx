import { Pressable, ScrollView, View } from 'react-native';

import { useHover } from '@/components/ui/motion';
import { HAIRLINE } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';

export type TabItem<T extends string = string> = { key: T; label: string; /** Small count after the label. */ count?: number };

function TabButton({ label, count, active, onPress }: { label: string; count?: number; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      {...handlers}
      style={{ minHeight: 44, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}>
      <Text size={14} weight="medium" style={{ color: active ? colors.text : hovered ? colors.text2 : colors.muted }} numberOfLines={1}>
        {label}
      </Text>
      {count ? (
        <Text size={12} weight="medium" style={{ color: colors.muted }}>
          {count}
        </Text>
      ) : null}
      <View style={{ position: 'absolute', left: 14, right: 14, bottom: -1, height: 1.5, backgroundColor: active ? colors.text : 'transparent' }} />
    </Pressable>
  );
}

/**
 * Plain text tabs with a thin underline on the active one (course page: Stream, Assignments, People...). Scrolls sideways
 * when it does not fit, with a hairline under the whole row. Controlled: `value` + `onChange`.
 */
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: readonly TabItem<T>[]; value: T; onChange: (k: T) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ borderBottomWidth: HAIRLINE, borderBottomColor: colors.divider }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        {tabs.map((t) => (
          <TabButton key={t.key} label={t.label} count={t.count} active={t.key === value} onPress={() => onChange(t.key)} />
        ))}
      </ScrollView>
    </View>
  );
}

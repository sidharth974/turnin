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
      style={{ minHeight: 48, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, backgroundColor: hovered && !active ? colors.surface2 : 'transparent', borderTopLeftRadius: 8, borderTopRightRadius: 8 }}>
      <Text size={14.5} weight={active ? 'semibold' : 'medium'} style={{ color: active ? colors.accentInk : colors.muted }} numberOfLines={1}>
        {label}
      </Text>
      {count ? (
        <Text size={12} weight="semibold" style={{ color: active ? colors.accentInk : colors.muted }}>
          {count}
        </Text>
      ) : null}
      <View style={{ position: 'absolute', left: 10, right: 10, bottom: 0, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: active ? colors.accentInk : 'transparent' }} />
    </Pressable>
  );
}

/**
 * Plain underlined text tabs (course page: Stream, Assignments, People...). Scrolls sideways when it does not fit,
 * with a hairline under the whole row. Controlled: `value` + `onChange`.
 */
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: readonly TabItem<T>[]; value: T; onChange: (k: T) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ borderBottomWidth: HAIRLINE, borderBottomColor: colors.border }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        {tabs.map((t) => (
          <TabButton key={t.key} label={t.label} count={t.count} active={t.key === value} onPress={() => onChange(t.key)} />
        ))}
      </ScrollView>
    </View>
  );
}

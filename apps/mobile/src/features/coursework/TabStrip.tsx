import { Pressable, ScrollView, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { TOUCH } from '@/theme/tokens';

export type TabDef<T extends string> = { value: T; label: string; count?: number };

/** Horizontally scrolling underline tabs (course pages). Selected tab uses the accent as text + underline. */
export function TabStrip<T extends string>({ tabs, value, onChange, label = 'Sections' }: { tabs: TabDef<T>[]; value: T; onChange: (v: T) => void; label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={label} contentContainerStyle={{ gap: 4 }}>
        {tabs.map((t) => {
          const on = t.value === value;
          return (
            <Pressable
              key={t.value}
              accessibilityRole="tab"
              accessibilityLabel={t.count ? `${t.label}, ${t.count}` : t.label}
              accessibilityState={{ selected: on }}
              onPress={() => onChange(t.value)}
              style={{ minHeight: TOUCH, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, borderBottomWidth: 2, borderBottomColor: on ? colors.accentInk : 'transparent', marginBottom: -1 }}>
              <Text size={14.5} weight={on ? 'semibold' : 'medium'} color={on ? 'accentInk' : 'muted'}>
                {t.label}
              </Text>
              {t.count ? (
                <Text size={12} weight="semibold" color="muted">
                  {t.count}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

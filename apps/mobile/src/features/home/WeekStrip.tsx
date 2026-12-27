import { Pressable, View } from 'react-native';

import { isHovered } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import type { WeekDay } from '@/lib/home';
import { useTheme } from '@/theme/theme-provider';

/**
 * Monday to Sunday strip with the number of deadlines per day (up to three dots, real counts in the label). Today is a
 * filled number; tapping a day selects it (tap again to clear) so the list below can filter.
 */
export function WeekStrip({ days, counts, selected, onSelect }: { days: WeekDay[]; counts: Map<string, number>; selected: string | null; onSelect: (key: string | null) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 4 }}>
      {days.map((d) => {
        const n = counts.get(d.key) ?? 0;
        const on = selected === d.key;
        return (
          <Pressable
            key={d.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${d.date.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })}, ${n === 0 ? 'nothing due' : `${n} due`}${d.isToday ? ', today' : ''}`}
            onPress={() => onSelect(on ? null : d.key)}
            style={(st) => ({ flex: 1, minWidth: 0, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: 12, backgroundColor: on ? colors.surface2 : isHovered(st) ? colors.accentSoft : 'transparent', borderWidth: 1, borderColor: on ? colors.border : 'transparent' })}>
            <Text size={12} color={d.isPast ? 'muted' : 'text2'}>
              {d.label}
            </Text>
            <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: d.isToday ? colors.accent : 'transparent' }}>
              <Text size={14} weight={d.isToday ? 'medium' : 'regular'} style={{ color: d.isToday ? colors.onAccent : d.isPast ? colors.muted : colors.text }}>
                {d.day}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 3, height: 5, alignItems: 'center' }}>
              {Array.from({ length: Math.min(n, 3) }, (_, i) => (
                <View key={i} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: d.isPast ? colors.muted : colors.text }} />
              ))}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

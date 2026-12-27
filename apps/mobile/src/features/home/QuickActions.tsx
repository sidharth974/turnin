import type { LucideIcon } from 'lucide-react-native';
import { Pressable, ScrollView } from 'react-native';

import { useHover } from '@/components/ui/motion';
import { HAIRLINE } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';

export type QuickAction = { label: string; icon: LucideIcon; onPress: () => void; /** Set so a menu can anchor to the pill. */ setAnchor?: (r: { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null) => void };

function Pill({ a }: { a: QuickAction }) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  const Icon = a.icon;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a.label} onPress={a.onPress} {...handlers} style={({ pressed }) => ({ height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 999, borderWidth: HAIRLINE, borderColor: colors.border, backgroundColor: pressed ? colors.surface2 : hovered ? colors.accentSoft : 'transparent' })}>
      <Icon size={14} color={colors.text2} strokeWidth={1.5} />
      <Text size={13} weight="medium" color="text2">
        {a.label}
      </Text>
    </Pressable>
  );
}

/** Row of uniform 36 px pills; scrolls sideways on phones (bleeds to the screen edge via `bleed`). */
export function QuickActions({ actions, bleed = 0 }: { actions: QuickAction[]; bleed?: number }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -bleed, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: bleed, alignItems: 'center' }}>
      {actions.map((a) => (
        <Pill key={a.label} a={a} />
      ))}
    </ScrollView>
  );
}

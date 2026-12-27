import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';

/** Calm replacement for a stack of zero rows: a tiny line-art check, one line, one hint, on the column's left edge. */
export function AllClear({ title = 'All caught up', hint }: { title?: string; hint: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="summary" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 }}>
      <Svg width={40} height={40} viewBox="0 0 40 40" fill="none">
        <Circle cx={20} cy={20} r={18} stroke={colors.border} strokeWidth={1.5} />
        <Path d="M12.5 20.5l5 5 10-11" stroke={colors.text2} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text size={14} weight="medium">
          {title}
        </Text>
        <Text variant="meta" color="muted">
          {hint}
        </Text>
      </View>
    </View>
  );
}

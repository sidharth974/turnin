import { Platform, ScrollView, View } from 'react-native';

import { HAIRLINE } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

export const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, SFMono-Regular, Menlo, monospace' });

/** Read-only monospace viewer with line numbers and horizontal scroll (code, stdin, expected output). */
export function CodeBlock({ code, title, maxHeight, numbers = true }: { code: string; title?: string; maxHeight?: number; numbers?: boolean }) {
  const { colors } = useTheme();
  const lines = (code || '').replace(/\r\n/g, '\n').split('\n');
  const w = String(lines.length).length;
  return (
    <View style={{ borderRadius: radius.field, backgroundColor: colors.surface2, overflow: 'hidden' }}>
      {title ? (
        <View style={{ paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: HAIRLINE, borderBottomColor: colors.border }}>
          <Text size={12.5} weight="medium" color="text2" style={{ fontFamily: MONO }}>
            {title}
          </Text>
        </View>
      ) : null}
      <ScrollView style={{ maxHeight }} nestedScrollEnabled>
        <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator>
          <View style={{ flexDirection: 'row', padding: 12, gap: 12 }}>
            {numbers ? (
              <Text size={12.5} lineHeight={19} color="muted" selectable={false} align="right" style={{ fontFamily: MONO, minWidth: w * 8 }} accessibilityElementsHidden importantForAccessibility="no">
                {lines.map((_, i) => i + 1).join('\n')}
              </Text>
            ) : null}
            <Text size={12.5} lineHeight={19} selectable style={{ fontFamily: MONO }}>
              {code || ' '}
            </Text>
          </View>
        </ScrollView>
      </ScrollView>
    </View>
  );
}

import { useMemo } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Text } from '@/components/ui/text';
import { avatarSvg } from '@/lib/avatar';
import { parseAvatar } from '@/lib/avatar-code';
import { initials } from '@/lib/format';
import { useCourseColor, useTheme } from '@/theme/theme-provider';

/**
 * Round avatar. `code` is the stored `db:<style>:<seed>` value; with no/invalid code it shows initials of `name`
 * on a quiet neutral disc (or a brand course colour when `color` is given).
 */
export function Avatar({ name, code, size = 40, color }: { name?: string | null; code?: string | null; size?: number; /** Course colour (id / hex / index): initials on that colour instead of a seeded pastel. */ color?: string | number | null }) {
  const cc = useCourseColor(color);
  const { colors } = useTheme();
  const parsed = parseAvatar(code);
  const xml = useMemo(() => (parsed ? avatarSvg(parsed.style, parsed.seed) : null), [parsed?.style, parsed?.seed]); // eslint-disable-line react-hooks/exhaustive-deps
  if (xml) {
    return (
      <View accessibilityLabel={name ? `${name}, avatar` : 'Avatar'} accessibilityRole="image" style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
        <SvgXml xml={xml} width={size} height={size} />
      </View>
    );
  }
  return (
    <View
      accessibilityLabel={name ? `${name}, avatar` : 'Avatar'}
      accessibilityRole="image"
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: color != null ? cc.solid : colors.surface2, borderWidth: color != null ? 0 : 1, borderColor: colors.border }}>
      <Text size={Math.max(11, Math.round(size * 0.38))} weight="medium" lineHeight={size - (color != null ? 0 : 2)} style={{ color: color != null ? cc.onSolid : colors.text2 }}>
        {initials(name)}
      </Text>
    </View>
  );
}

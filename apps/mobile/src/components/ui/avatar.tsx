import { useMemo } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Text } from '@/components/ui/text';
import { avatarSvg } from '@/lib/avatar';
import { parseAvatar, pastelForSeed } from '@/lib/avatar-code';
import { initials } from '@/lib/format';
import { useCourseColor } from '@/theme/theme-provider';

/**
 * Round avatar. `code` is the stored `db:<style>:<seed>` value; with no/invalid code it shows initials of `name`
 * on a soft seeded pastel (initials text is dark ink so contrast holds on every pastel).
 */
export function Avatar({ name, code, size = 40, color }: { name?: string | null; code?: string | null; size?: number; /** Course colour (id / hex / index): initials on that colour instead of a seeded pastel. */ color?: string | number | null }) {
  const cc = useCourseColor(color);
  const parsed = parseAvatar(code);
  const xml = useMemo(() => (parsed ? avatarSvg(parsed.style, parsed.seed) : null), [parsed?.style, parsed?.seed]); // eslint-disable-line react-hooks/exhaustive-deps
  if (xml) {
    return (
      <View accessibilityLabel={name ? `${name}, avatar` : 'Avatar'} accessibilityRole="image" style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
        <SvgXml xml={xml} width={size} height={size} />
      </View>
    );
  }
  const seed = name || '?';
  return (
    <View
      accessibilityLabel={name ? `${name}, avatar` : 'Avatar'}
      accessibilityRole="image"
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: color != null ? cc.solid : `#${pastelForSeed(seed)}` }}>
      <Text size={Math.max(11, Math.round(size * 0.38))} weight="semibold" lineHeight={size} style={{ color: color != null ? cc.onSolid : '#202124' }}>
        {initials(name)}
      </Text>
    </View>
  );
}

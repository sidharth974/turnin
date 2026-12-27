import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useBreakpoint } from '@/components/ui/layout';
import { Text } from '@/components/ui/text';
import { useCourseColor } from '@/theme/theme-provider';

/** Solid round dot in a course colour: the leading mark of a course row / sidebar entry. `color` = course id, colour id or hex. */
export function CourseDot({ color, size = 10, style }: { color?: string | number | null; size?: number; style?: StyleProp<ViewStyle> }) {
  const c = useCourseColor(color);
  return <View accessibilityElementsHidden importantForAccessibility="no" style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.solid }, style]} />;
}

/** Small course-colour tile with a letter (rounded square). Prefer `CourseDot`; the tile is for avatars in pickers. */
export function CourseTile({ color, label, size = 28 }: { color?: string | number | null; label: string; size?: number }) {
  const c = useCourseColor(color);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), backgroundColor: c.solid, alignItems: 'center', justifyContent: 'center' }}>
      <Text size={Math.round(size * 0.45)} weight="medium" lineHeight={size} style={{ color: c.onSolid }}>
        {label.trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}

/**
 * Quiet course header (design v3): a small course dot + "CODE · term" line, then the big light title, an optional
 * `right` action and `children` (e.g. a stat line). No coloured slab: the colour is one 8 px dot.
 */
export function CourseBanner({ title, code, term, color, right, children, compact }: { title: string; code?: string; term?: string | null; color?: string | number | null; right?: ReactNode; children?: ReactNode; compact?: boolean }) {
  const { isWide } = useBreakpoint();
  const meta = [code, term].filter(Boolean).join('  ·  ');
  return (
    <View accessibilityRole="header" style={{ paddingTop: compact ? 4 : isWide ? 8 : 4, gap: 10 }}>
      {meta ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <CourseDot color={color} size={8} />
          <Text size={13} weight="medium" color="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
            {meta}
          </Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <Text size={compact ? 24 : isWide ? 40 : 32} lineHeight={compact ? 30 : isWide ? 46 : 38} weight="light" numberOfLines={2} style={{ flex: 1 }}>
          {title}
        </Text>
        {right}
      </View>
      {children}
    </View>
  );
}

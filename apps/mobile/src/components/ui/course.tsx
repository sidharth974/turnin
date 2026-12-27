import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useBreakpoint } from '@/components/ui/layout';
import { PadContext } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useCourseColor } from '@/theme/theme-provider';
import { radius, withAlpha } from '@/theme/tokens';
import { useContext } from 'react';

/** Solid round dot in a course colour: the leading mark of a course row / sidebar entry. `color` = course id, colour id or hex. */
export function CourseDot({ color, size = 10, style }: { color?: string | number | null; size?: number; style?: StyleProp<ViewStyle> }) {
  const c = useCourseColor(color);
  return <View accessibilityElementsHidden importantForAccessibility="no" style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.solid }, style]} />;
}

/** Course-colour tile with a letter/glyph (rounded square), the Classroom-style course avatar. */
export function CourseTile({ color, label, size = 40 }: { color?: string | number | null; label: string; size?: number }) {
  const c = useCourseColor(color);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), backgroundColor: c.solid, alignItems: 'center', justifyContent: 'center' }}>
      <Text size={Math.round(size * 0.42)} weight="bold" lineHeight={size} style={{ color: c.onSolid }}>
        {label.trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}

/**
 * Classroom-style course banner: a full-width band in the course colour with the title in high-contrast text, the code
 * and term below, an optional `right` action and `children` (e.g. a stat line). Bleeds to the screen edge on narrow
 * layouts; on wide layouts it is a rounded band inside the content width.
 */
export function CourseBanner({ title, code, term, color, right, children, compact }: { title: string; code?: string; term?: string | null; color?: string | number | null; right?: ReactNode; children?: ReactNode; compact?: boolean }) {
  const c = useCourseColor(color);
  const { isWide } = useBreakpoint();
  const pad = useContext(PadContext);
  const meta = [code, term].filter(Boolean).join('  ·  ');
  const deco = withAlpha(c.onSolid === '#FFFFFF' ? '#FFFFFF' : '#202124', 0.1);
  return (
    <View
      accessibilityRole="header"
      style={{
        backgroundColor: c.solid,
        overflow: 'hidden',
        marginHorizontal: isWide ? 0 : -pad,
        borderRadius: isWide ? radius.feature : 0,
        paddingHorizontal: isWide ? 28 : pad,
        paddingVertical: compact ? 16 : 24,
        minHeight: compact ? 0 : 120,
        justifyContent: 'flex-end',
        gap: 6,
      }}>
      <View pointerEvents="none" style={{ position: 'absolute', right: -40, top: -50, width: 190, height: 190, borderRadius: 95, backgroundColor: deco }} />
      <View pointerEvents="none" style={{ position: 'absolute', right: 80, bottom: -70, width: 130, height: 130, borderRadius: 65, backgroundColor: deco }} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text size={isWide ? 30 : 26} lineHeight={isWide ? 36 : 32} weight="bold" numberOfLines={2} style={{ color: c.onSolid }}>
            {title}
          </Text>
          {meta ? (
            <Text size={14} weight="medium" numberOfLines={1} style={{ color: c.onSolid, opacity: 0.92 }}>
              {meta}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

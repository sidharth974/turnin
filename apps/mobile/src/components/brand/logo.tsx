import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * Mark geometry on a 64-unit integer grid: a sharp "T" (stem + left-extending bar) with a round dot. Mirrored by
 * scripts/make-icons.py and logo.svg. Render at a size that is a multiple of 32 (32, 64) so edges land on whole pixels.
 */
export const MARK = {
  bar: 'M14 14L35 14L35 23L14 23Z',
  stem: 'M26 14L35 14L35 51L26 51Z',
  dot: { cx: 44.5, cy: 19.5, r: 5.5 },
} as const;

/**
 * Turnin mark. With `tile` (default) it is a solid square with sharp corners (`color`, black by default) holding the
 * white mark; without it only the mark is drawn in `color`.
 */
export function Logo({ size = 32, tile = true, color = '#0A0A0A', markColor = '#FFFFFF' }: { size?: number; tile?: boolean; color?: string; markColor?: string }) {
  const fill = tile ? markColor : color;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityRole="image" accessibilityLabel="Turnin">
      {tile ? <Rect width={64} height={64} fill={color} /> : null}
      <Path d={MARK.bar} fill={fill} />
      <Path d={MARK.stem} fill={fill} />
      <Circle cx={MARK.dot.cx} cy={MARK.dot.cy} r={MARK.dot.r} fill={fill} />
    </Svg>
  );
}

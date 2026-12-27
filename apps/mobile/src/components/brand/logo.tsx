import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Mark geometry in a 100 box: a sharp "T" (stem + left-extending bar) with a round dot. Mirrored by scripts/make-icons.py and logo.svg. */
export const MARK = {
  bar: 'M22.0 20.0L55.0 20.0L55.0 35.0L22.0 35.0Z',
  stem: 'M40.0 20.0L55.0 20.0L55.0 78.0L40.0 78.0Z',
  dot: { cx: 69.3, cy: 28.1, r: 8.9 },
} as const;

/**
 * Turnin mark. With `tile` (default) it is a solid square with sharp corners (`color`, black by default) holding the
 * white mark; without it only the mark is drawn in `color`.
 */
export function Logo({ size = 40, tile = true, color = '#0A0A0A', markColor = '#FFFFFF' }: { size?: number; tile?: boolean; color?: string; markColor?: string }) {
  const fill = tile ? markColor : color;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityRole="image" accessibilityLabel="Turnin">
      {tile ? <Rect width={100} height={100} fill={color} /> : null}
      <Path d={MARK.bar} fill={fill} />
      <Path d={MARK.stem} fill={fill} />
      <Circle cx={MARK.dot.cx} cy={MARK.dot.cy} r={MARK.dot.r} fill={fill} />
    </Svg>
  );
}

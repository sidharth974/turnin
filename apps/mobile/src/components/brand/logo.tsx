import Svg, { Path, Rect } from 'react-native-svg';

/** Turnin mark: a sheet of paper with a folded corner and a check. `tile` draws the rounded indigo app tile behind it. */
export function Logo({ size = 40, tile = true, color = '#3F4BD8' }: { size?: number; tile?: boolean; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityRole="image" accessibilityLabel="Turnin">
      {tile ? <Rect width={100} height={100} rx={22} fill={color} /> : null}
      <Path d="M34 20h25l16 16v43a7 7 0 0 1-7 7H34a7 7 0 0 1-7-7V27a7 7 0 0 1 7-7z" fill={tile ? '#FFFFFF' : color} />
      <Path d="M59 20v16h16z" fill={tile ? '#CDD2FA' : '#8C95EC'} />
      <Path d="M39 54l9 9 16-21" fill="none" stroke={tile ? color : '#FFFFFF'} strokeWidth={7.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

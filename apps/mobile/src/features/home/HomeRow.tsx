import { Bell, Check, ChevronRight, CircleHelp, ClipboardCheck, GraduationCap, Megaphone, Scale, ShieldAlert, UserPlus, type LucideIcon } from 'lucide-react-native';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { CourseDot } from '@/components/ui/course';
import { useHover } from '@/components/ui/motion';
import { Divider } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { categoryFor } from '@/lib/notifications';
import { relativeTime } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';

/** Thin 2 px progress line (0..1) in the hairline track colour. */
export function ProgressLine({ value }: { value: number }) {
  const { colors } = useTheme();
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={{ height: 2, borderRadius: 1, backgroundColor: colors.divider, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(v * 100)}%`, height: 2, backgroundColor: colors.text2 }} />
    </View>
  );
}

/** Rows separated by hairlines. Rows are inset 8 px (hover rect) but their content sits on the shared left edge. */
export function HomeList({ children }: { children: ReactNode }) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View>
      {items.map((c, i) => (
        <Fragment key={isValidElement(c) && c.key != null ? c.key : i}>
          {i > 0 ? <Divider /> : null}
          {c}
        </Fragment>
      ))}
    </View>
  );
}

/**
 * Compact list row (44+): leading mark, title, one muted line, a value and a chevron, optional 2 px progress line under the
 * text. All content sits on the column's left edge: only the hover/press rect bleeds 8 px.
 */
export function HomeRow({ title, secondary, lead, value, valueStrong, trailing, onPress, muted, progress, chevron }: { title: string; secondary?: string; lead?: ReactNode; value?: string; valueStrong?: boolean; trailing?: ReactNode; onPress?: () => void; muted?: boolean; progress?: number | null; chevron?: boolean }) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  const showChevron = chevron ?? (!!onPress && !trailing);
  const content = (
    <>
      {lead ? <View style={{ width: 16, alignItems: 'center', flexShrink: 0 }}>{lead}</View> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text size={14} lineHeight={20} weight="medium" color={muted ? 'muted' : 'text'} numberOfLines={1}>
          {title}
        </Text>
        {secondary ? (
          <Text variant="meta" color="muted" numberOfLines={1}>
            {secondary}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text size={14} weight={valueStrong ? 'medium' : 'regular'} color={valueStrong ? 'text' : 'muted'} style={{ flexShrink: 0 }}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {showChevron ? <ChevronRight size={16} color={colors.muted} strokeWidth={1.5} /> : null}
    </>
  );
  const s = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 48, paddingTop: 10, paddingBottom: progress != null ? 18 : 10, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: 8 };
  // The progress line runs under the whole row (text to chevron) so every row's line has the same length.
  const line = progress != null ? <View style={{ position: 'absolute', left: lead ? 36 : 8, right: 8, bottom: 9 }}><ProgressLine value={progress} /></View> : null;
  if (!onPress) return <View style={s}>{content}{line}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, secondary, value].filter(Boolean).join(', ')} onPress={onPress} {...handlers} style={({ pressed }) => [s, { backgroundColor: pressed ? colors.surface2 : hovered ? colors.accentSoft : 'transparent' }]}>
      {content}
      {line}
    </Pressable>
  );
}

/** One "needs attention" line: thin icon, label, count and chevron. Zero = muted with a check and no action. */
export function AttentionRow({ icon: Icon, label, count, secondary, onPress }: { icon: LucideIcon; label: string; count: number; secondary?: string; onPress: () => void }) {
  const { colors } = useTheme();
  const zero = count === 0;
  return (
    <HomeRow
      muted={zero}
      title={label}
      secondary={zero ? undefined : secondary}
      lead={<Icon size={16} color={zero ? colors.muted : colors.text2} strokeWidth={1.5} />}
      value={zero ? undefined : String(count)}
      valueStrong
      trailing={zero ? <Check size={16} color={colors.muted} strokeWidth={1.5} /> : undefined}
      onPress={zero ? undefined : onPress}
    />
  );
}

/** Course line: colour dot, "CODE · title", one muted line and a thin progress line. */
export function CourseRow({ color, code, title, secondary, progress, onPress }: { color?: string | number | null; code: string; title: string; secondary?: string; progress?: number | null; onPress: () => void }) {
  return <HomeRow lead={<CourseDot color={color} size={8} />} title={`${code} · ${title}`} secondary={secondary} progress={progress} onPress={onPress} />;
}

const ACTIVITY_ICON: Record<string, LucideIcon> = { doubts: CircleHelp, regrades: Scale, grades: GraduationCap, deadlines: ClipboardCheck, community: ShieldAlert, course: UserPlus, other: Bell };

/** One event of the activity feed (a notification): thin icon, title, relative time. */
export function ActivityRow({ kind, refType, title, at, onPress }: { kind: string; refType?: string | null; title: string; at: string; onPress?: () => void }) {
  const { colors } = useTheme();
  const cat = categoryFor(kind, refType);
  const Icon = kind.includes('post') || kind.includes('announce') ? Megaphone : (ACTIVITY_ICON[cat] ?? Bell);
  return <HomeRow lead={<Icon size={16} color={colors.muted} strokeWidth={1.5} />} title={title} value={relativeTime(at)} onPress={onPress} chevron={false} />;
}

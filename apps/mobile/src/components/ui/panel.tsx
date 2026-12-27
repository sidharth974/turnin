import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useHover } from '@/components/ui/motion';
import { HAIRLINE, Switch } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/**
 * Compact bordered option card (radius 16, hairline): 14/500 title, muted description (up to 3 lines) and a chevron.
 * Pressable when `onPress` is set; `selected` darkens the ring. Used for model-style pickers and settings groups.
 */
export function OptionCard({ title, description, onPress, selected, children, trailing, chevron }: { title: string; description?: string; onPress?: () => void; selected?: boolean; children?: ReactNode; trailing?: ReactNode; chevron?: boolean }) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  const showChevron = chevron ?? (!!onPress && !trailing);
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text size={14} weight="medium" style={{ flex: 1 }} numberOfLines={2}>
          {title}
        </Text>
        {trailing}
        {showChevron ? <ChevronRight size={16} color={colors.muted} strokeWidth={1.5} /> : null}
      </View>
      {description ? (
        <Text size={13} color="muted" numberOfLines={3}>
          {description}
        </Text>
      ) : null}
      {children}
    </>
  );
  const style = { borderRadius: radius.card, borderWidth: HAIRLINE, borderColor: selected ? colors.text : colors.border, backgroundColor: hovered && onPress ? colors.surface2 : colors.surface, padding: 14, gap: 6 } as const;
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, description].filter(Boolean).join(', ')} accessibilityState={{ selected: !!selected }} onPress={onPress} {...handlers} style={style}>
      {body}
    </Pressable>
  );
}

/** Muted collapsible section title with a chevron (Tools / Advanced settings). Controlled or uncontrolled. */
export function SectionToggleHeader({ title, open, onToggle }: { title: string; open: boolean; onToggle: () => void }) {
  const { colors } = useTheme();
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={onToggle} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 }}>
      <Text size={13} color="muted">
        {title}
      </Text>
      <Icon size={16} color={colors.text2} strokeWidth={1.5} />
    </Pressable>
  );
}

/** `SectionToggleHeader` + body that collapses. */
export function CollapsibleSection({ title, defaultOpen = true, children, gap = 4 }: { title: string; defaultOpen?: boolean; children: ReactNode; gap?: number }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={{ gap }}>
      <SectionToggleHeader title={title} open={open} onToggle={() => setOpen((v) => !v)} />
      {open ? children : null}
    </View>
  );
}

/** Label (+ optional muted subtitle) on the left, `Switch` on the right. */
export function ToggleRow({ label, subtitle, value, onValueChange, disabled }: { label: string; subtitle?: string; value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 }}>
      <View style={{ flex: 1, gap: 1 }}>
        <Text size={14}>{label}</Text>
        {subtitle ? (
          <Text size={12} color="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onValueChange} disabled={disabled} accessibilityLabel={label} />
    </View>
  );
}

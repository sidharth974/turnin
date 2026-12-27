import { BadgeCheck, Check, CircleAlert, Clock, MinusCircle, Pencil, Undo2, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { statusMeta, type StatusIcon } from '@/lib/status';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';
import { HAIRLINE } from '@/components/ui/primitives';

const ICONS: Record<StatusIcon, LucideIcon> = {
  'circle-alert': CircleAlert,
  pencil: Pencil,
  check: Check,
  clock: Clock,
  'badge-check': BadgeCheck,
  undo: Undo2,
  'minus-circle': MinusCircle,
};

/** Status of a submission/assignment for the viewer: coloured icon + quiet label on a hairline pill (meaning is never colour-only). */
export function StatusPill({ status, label, compact }: { status: string | null | undefined; /** Override the default label, e.g. "Graded 18/20". */ label?: string; compact?: boolean }) {
  const { colors } = useTheme();
  const m = statusMeta(status);
  const fg = colors.status[m.token];
  const Icon = ICONS[m.icon];
  const text = label ?? m.label;
  return (
    <View
      accessible
      accessibilityLabel={`Status: ${text}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: compact ? 1 : 3, paddingHorizontal: compact ? 8 : 10, borderRadius: radius.pill, borderWidth: HAIRLINE, borderColor: colors.border, backgroundColor: colors.surface2 }}>
      <Icon size={compact ? 11 : 12} color={fg} strokeWidth={1.5} />
      <Text size={compact ? 11 : 12} weight="medium" color="text2" lineHeight={compact ? 14 : 16}>
        {text}
      </Text>
    </View>
  );
}

import { View } from 'react-native';

import { Text, type TextColor } from '@/components/ui/text';
import { statusMeta } from '@/lib/status';
import { useTheme } from '@/theme/theme-provider';

type Tone = 'muted' | 'danger' | 'warn' | 'ok';

/** Quiet trailing status for list rows: plain 13 px text (optionally with a 6 px dot). Only urgent states are coloured. No pill, no outline. */
export function QuietText({ label, tone = 'muted', dot }: { label: string; tone?: Tone; dot?: boolean }) {
  const { colors } = useTheme();
  const color: TextColor = tone === 'muted' ? 'muted' : tone;
  const dotColor = tone === 'muted' ? colors.muted : colors[tone];
  return (
    <View accessible accessibilityLabel={`Status: ${label}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dotColor }} /> : null}
      <Text size={13} color={color}>
        {label}
      </Text>
    </View>
  );
}

/** Submission/assignment status as quiet text: missing = red, returned/late = orange, everything else muted. */
export function QuietStatus({ status, label }: { status: string | null | undefined; label?: string }) {
  const m = statusMeta(status);
  const tone: Tone = m.token === 'missing' ? 'danger' : m.token === 'late' || m.token === 'returned' ? 'warn' : 'muted';
  return <QuietText label={label ?? m.label} tone={tone} dot={tone !== 'muted'} />;
}

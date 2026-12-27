import { CircleAlert, Clock, Send } from 'lucide-react-native';
import { View } from 'react-native';

import { Button } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { dateTimeLabel } from '@/lib/format';
import { latePreview, type LatePolicy } from '@/lib/grading';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** Final review before turning work in: what is included, late penalty preview, warnings. */
export function SubmitSheet({ visible, onClose, onConfirm, busy, title, lines, warnings, dueAt, policy, resubmit }: { visible: boolean; onClose: () => void; onConfirm: () => void; busy: boolean; title: string; lines: string[]; warnings?: string[]; dueAt: string | null; policy: LatePolicy; resubmit: boolean }) {
  const { colors } = useTheme();
  const late = latePreview(policy, dueAt);
  return (
    <Sheet visible={visible} onClose={busy ? () => {} : onClose} title="Review and submit">
      <View style={{ gap: 12, padding: 10 }}>
        <Text variant="rowTitle">{title}</Text>
        <View style={{ backgroundColor: colors.surface2, borderRadius: radius.field, padding: 12, gap: 6 }}>
          {lines.map((l) => (
            <Text key={l} variant="meta" color="text2">
              {l}
            </Text>
          ))}
        </View>
        {late.late ? (
          <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 10, backgroundColor: `${colors.warn}1F`, borderRadius: radius.field, padding: 12 }}>
            <Clock size={18} color={colors.warn} strokeWidth={2} />
            <Text variant="meta" color="text" style={{ flex: 1 }}>
              {late.blocked ? 'The deadline has passed and late work may not be accepted.' : `This will be marked late (${late.days} day${late.days === 1 ? '' : 's'})${late.pct ? ` with a ${late.pct}% penalty` : ''}.`}
            </Text>
          </View>
        ) : null}
        {(warnings ?? []).map((w) => (
          <View key={w} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <CircleAlert size={16} color={colors.warn} strokeWidth={2} />
            <Text variant="meta" color="text2" style={{ flex: 1 }}>
              {w}
            </Text>
          </View>
        ))}
        <Text variant="caption" color="muted">
          {resubmit ? `You can unsubmit and change your work until ${dueAt ? dateTimeLabel(dueAt) : 'the assignment closes'}.` : 'You will not be able to change this after submitting.'} You get a receipt with a verification hash.
        </Text>
        <Button label="Submit now" icon={Send} onPress={onConfirm} loading={busy} full />
        <Button label="Keep editing" variant="ghost" onPress={onClose} disabled={busy} full />
      </View>
    </Sheet>
  );
}

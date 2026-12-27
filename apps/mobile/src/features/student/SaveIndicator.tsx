import { Check, CloudOff, LoaderCircle, Pencil, TriangleAlert } from 'lucide-react-native';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import type { SaveStatus } from '@/features/student/useAnswerDraft';
import { relativeTime } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';

/** "Draft saved" indicator: icon + words, never colour only. */
export function SaveIndicator({ status, savedAt, error }: { status: SaveStatus; savedAt: number | null; error?: string | null }) {
  const { colors } = useTheme();
  const meta = {
    idle: { Icon: Pencil, text: 'Not saved yet', color: colors.muted },
    dirty: { Icon: Pencil, text: 'Unsaved changes', color: colors.muted },
    saving: { Icon: LoaderCircle, text: 'Saving...', color: colors.muted },
    saved: { Icon: Check, text: savedAt ? `Draft saved ${relativeTime(new Date(savedAt).toISOString())}` : 'Draft saved', color: colors.ok },
    offline: { Icon: CloudOff, text: 'Offline: your work is kept on this device and will sync', color: colors.warn },
    error: { Icon: TriangleAlert, text: error ?? 'Could not save', color: colors.danger },
  }[status];
  return (
    <View accessibilityRole="text" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <meta.Icon size={14} color={meta.color} strokeWidth={1.5} />
      <Text variant="caption" style={{ color: meta.color, flexShrink: 1 }}>
        {meta.text}
      </Text>
    </View>
  );
}

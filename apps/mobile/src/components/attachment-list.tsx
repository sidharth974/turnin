import { File as FileIcon, FileText, Image as ImageIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { openAttachment, type AttachmentRef } from '@/lib/api/files';
import { errorMessage } from '@/lib/errors';
import { formatBytes } from '@/lib/format';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius, TOUCH } from '@/theme/tokens';

/** Read-only list of attachments from a view's `attachments` jsonb; tapping opens a fresh signed URL. */
export function AttachmentList({ items }: { items: AttachmentRef[] | null | undefined }) {
  const { colors } = useTheme();
  const toast = useToast();
  if (!items || items.length === 0) return null;
  return (
    <View style={{ gap: 6 }}>
      {items.map((a) => {
        const Icon = a.mime?.startsWith('image/') ? ImageIcon : a.mime?.startsWith('text/') || a.mime === 'application/pdf' ? FileText : FileIcon;
        return (
          <Pressable
            key={a.id}
            accessibilityRole="link"
            accessibilityLabel={`Open attachment ${a.name}`}
            onPress={() => openAttachment(a).catch((e) => toast.error(errorMessage(e)))}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: TOUCH, paddingHorizontal: 12, borderRadius: radius.field, backgroundColor: pressed ? colors.border : colors.surface2 })}>
            <Icon size={16} color={colors.text2} strokeWidth={1.5} />
            <Text size={14} weight="medium" numberOfLines={1} style={{ flex: 1 }}>
              {a.name}
            </Text>
            <Text variant="caption" color="muted">
              {formatBytes(a.size)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

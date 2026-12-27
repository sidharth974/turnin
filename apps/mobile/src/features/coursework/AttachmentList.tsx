import { Download, File as FileIcon, FileText, Image as ImageIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { Row } from '@/components/ui/layout';
import { IconButton } from '@/components/ui/primitives';
import { openAttachment, type AttachmentRef } from '@/lib/api/files';
import { formatBytes } from '@/lib/format';
import { errorMessage } from '@/lib/errors';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** Attachments with a signed-URL open/download action (fresh URL per tap, 5 minute lifetime). */
export function AttachmentList({ items }: { items: AttachmentRef[] | null | undefined }) {
  const toast = useToast();
  const { colors } = useTheme();
  if (!items || items.length === 0) return null;
  return (
    <View style={{ backgroundColor: colors.surface2, borderRadius: radius.field, overflow: 'hidden' }}>
      {items.map((a) => (
        <Row
          key={a.id}
          icon={a.mime.startsWith('image/') ? ImageIcon : a.mime.startsWith('text/') || a.mime === 'application/pdf' ? FileText : FileIcon}
          title={a.name}
          secondary={formatBytes(a.size)}
          chevron={false}
          trailing={<IconButton icon={Download} label={`Open ${a.name}`} onPress={() => openAttachment(a).catch((e) => toast.error(errorMessage(e)))} />}
          onPress={() => openAttachment(a).catch((e) => toast.error(errorMessage(e)))}
        />
      ))}
    </View>
  );
}

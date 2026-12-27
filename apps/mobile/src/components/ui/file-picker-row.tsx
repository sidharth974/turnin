import { Camera, File as FileIcon, FileText, Image as ImageIcon, Paperclip, X } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { Button } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import type { PickedFile } from '@/lib/api/core';
import type { UploadItem } from '@/lib/api/uploads';
import { pickDocuments, pickImages } from '@/lib/files';
import { formatBytes } from '@/lib/format';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius, TOUCH } from '@/theme/tokens';

/**
 * Attachment list + "Add file" control. Presentational: feed it `useAttachmentUploader()`:
 * `<FilePickerRow items={up.items} onPick={up.add} onRemove={up.remove} />`.
 * `onPick` returns validation problems (strings) which are shown in a toast.
 */
export function FilePickerRow({
  items,
  onPick,
  onRemove,
  label = 'Attachments',
  disabled,
  mimeTypes,
  multiple = true,
}: {
  items: UploadItem[];
  onPick: (files: PickedFile[]) => string[] | void;
  onRemove: (key: string) => void;
  label?: string;
  disabled?: boolean;
  /** Restrict the document picker (MIME types). Extension limits are enforced by the uploader hook. */
  mimeTypes?: string[];
  multiple?: boolean;
}) {
  const { colors } = useTheme();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  const run = async (kind: 'files' | 'photos' | 'camera') => {
    setOpen(false);
    try {
      const files = kind === 'files' ? await pickDocuments({ multiple, types: mimeTypes }) : await pickImages({ multiple, camera: kind === 'camera' });
      if (files.length === 0) return;
      const problems = onPick(files);
      if (problems && problems.length) toast.error(problems[0]);
    } catch {
      toast.error('Could not open the file picker.');
    }
  };

  const start = () => {
    // Web has only one picker; native offers files / photos / camera.
    if (Platform.OS === 'web') void run('files');
    else setOpen(true);
  };

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text size={13} weight="semibold" color="text2">
          {label}
        </Text>
        <Button label="Add file" icon={Paperclip} variant="secondary" compact disabled={disabled} onPress={start} />
      </View>
      {items.map((it) => (
        <View key={it.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.field, backgroundColor: colors.surface2 }}>
          {it.mime.startsWith('image/') ? <ImageIcon size={16} color={colors.text2} strokeWidth={1.5} /> : it.mime.startsWith('text/') || it.mime === 'application/pdf' ? <FileText size={16} color={colors.text2} strokeWidth={1.5} /> : <FileIcon size={16} color={colors.text2} strokeWidth={1.5} />}
          <View style={{ flex: 1, gap: 4 }}>
            <Text size={14} weight="medium" numberOfLines={1}>
              {it.name}
            </Text>
            {it.status === 'uploading' ? (
              <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(it.progress * 100) }} style={{ height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' }}>
                <View style={{ width: `${Math.max(4, Math.round(it.progress * 100))}%`, height: 4, backgroundColor: colors.accent }} />
              </View>
            ) : it.status === 'error' ? (
              <Text variant="caption" color="danger">
                {it.error ?? 'Upload failed'}
              </Text>
            ) : (
              <Text variant="caption" color="muted">
                {formatBytes(it.size)} · uploaded
              </Text>
            )}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${it.name}`} onPress={() => onRemove(it.key)} style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
            <X size={16} color={colors.muted} strokeWidth={1.5} />
          </Pressable>
        </View>
      ))}
      <Sheet visible={open} onClose={() => setOpen(false)} title="Add attachment">
        <SheetAction label="Choose a file" icon={FileIcon} onPress={() => void run('files')} />
        <SheetAction label="Photo library" icon={ImageIcon} onPress={() => void run('photos')} />
        <SheetAction label="Take a photo" icon={Camera} onPress={() => void run('camera')} />
      </Sheet>
    </View>
  );
}

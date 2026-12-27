import { useEffect, useRef } from 'react';
import { Platform, TextInput, View } from 'react-native';

import { FilePickerRow } from '@/components/ui/file-picker-row';
import { HAIRLINE } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { SaveIndicator } from '@/features/student/SaveIndicator';
import type { useAnswerDraft } from '@/features/student/useAnswerDraft';
import { useEditorTelemetry } from '@/features/student/useEditorTelemetry';
import { AttachmentList } from '@/features/coursework/AttachmentList';
import type { AssignmentRow } from '@/lib/api/assignments';
import type { AttachmentRef } from '@/lib/api/files';
import type { useAttachmentUploader } from '@/lib/api/uploads';
import { countWords } from '@/lib/drafts';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { fonts, radius } from '@/theme/tokens';

type Draft = ReturnType<typeof useAnswerDraft>;
type Uploader = ReturnType<typeof useAttachmentUploader>;

/** Written + file assignments: typed answer (autosaved, paste blocked and reported) and file attachments. */
export function WrittenPanel({ assignment, draft, uploader, editable, submitted }: { assignment: AssignmentRow; draft: Draft; uploader: Uploader; editable: boolean; /** Files already on the submission (shown read-only when not editable). */ submitted?: AttachmentRef[] }) {
  const { colors } = useTheme();
  const toast = useToast();
  const isFile = assignment.kind === 'file';
  const s = assignment.settings ?? {};
  const textRef = useRef(draft.text);
  useEffect(() => {
    textRef.current = draft.text;
  }, [draft.text]);
  const telemetry = useEditorTelemetry({ assignmentId: assignment.id, enabled: editable && !isFile && draft.ready, getText: () => textRef.current });
  const warned = useRef(false);
  const notifyBlocked = () => {
    if (!warned.current) {
      warned.current = true;
      toast.error('Pasting is turned off here. Type your answer yourself.');
      setTimeout(() => {
        warned.current = false;
      }, 4000);
    }
  };

  const onChangeText = (next: string) => {
    if (isFile) return draft.setText(next);
    const r = telemetry.onChange(draft.text, next);
    if (r.blocked) notifyBlocked();
    else draft.setText(r.text);
  };

  const attachNode = (node: unknown) => {
    if (node) telemetry.attach(node, notifyBlocked);
  };

  const maxFiles = s.max_files ?? (isFile ? 5 : 3);
  const showFiles = isFile || maxFiles > 0;
  const words = countWords(draft.text);
  if (!editable) {
    // Closed, graded, submitted or excused: show what was turned in, read-only (no box, no Add file).
    const files = submitted ?? [];
    if (!draft.text.trim() && files.length === 0) {
      return (
        <Text variant="meta" color="muted">
          Nothing was submitted.
        </Text>
      );
    }
    return (
      <View style={{ gap: 16 }}>
        {draft.text.trim() ? (
          <View style={{ gap: 6 }}>
            <Text size={13} weight="medium" color="muted">
              {isFile ? 'Note to your professor' : 'Your answer'} · {words} word{words === 1 ? '' : 's'}
            </Text>
            <Text variant="body" selectable>
              {draft.text}
            </Text>
          </View>
        ) : null}
        <AttachmentList items={files} />
      </View>
    );
  }
  return (
    <View style={{ gap: 14 }}>
      {(
        <View style={{ gap: 6 }}>
          <Text size={13} weight="medium" color="text2">
            {isFile ? 'Note to your professor (optional)' : 'Your answer'}
            {!isFile && s.require_text ? ' *' : ''}
          </Text>
          <TextInput
            ref={attachNode as never}
            value={draft.text}
            onChangeText={onChangeText}
            onFocus={telemetry.onFocus}
            onBlur={telemetry.onBlur}
            editable={editable}
            multiline
            textAlignVertical="top"
            placeholder={isFile ? 'Anything your professor should know' : 'Type your answer here'}
            placeholderTextColor={colors.muted}
            accessibilityLabel={isFile ? 'Note to your professor' : 'Your answer'}
            style={[
              { minHeight: isFile ? 96 : 280, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.field, backgroundColor: colors.surface2, borderWidth: HAIRLINE, borderColor: colors.border, color: colors.text, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
              Platform.OS === 'web' ? ({ outlineStyle: 'none', resize: 'vertical' } as object) : null,
            ]}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <SaveIndicator status={draft.status} savedAt={draft.savedAt} error={draft.error} />
            <Text variant="caption" color="muted">
              {words} word{words === 1 ? '' : 's'} · {draft.text.length.toLocaleString()} characters
            </Text>
          </View>
        </View>
      )}
      {showFiles ? (
        <>
          <FilePickerRow label={isFile ? 'Files' : 'Attachments'} items={uploader.items} onPick={uploader.add} onRemove={uploader.remove} />
          <Text variant="caption" color="muted">
            {s.allowed_ext?.length ? `Allowed: ${s.allowed_ext.join(', ')}. ` : ''}Up to {maxFiles} file{maxFiles === 1 ? '' : 's'}, {s.max_mb ?? 25} MB each. Files are scanned before they attach.
          </Text>
        </>
      ) : null}
    </View>
  );
}

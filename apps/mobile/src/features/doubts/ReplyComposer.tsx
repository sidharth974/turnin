import { CheckCheck, Paperclip, Send } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { FilePickerRow } from '@/components/ui/file-picker-row';
import { TextArea } from '@/components/ui/forms';
import { Button, Chip, IconButton } from '@/components/ui/primitives';
import { useReplyDoubt } from '@/lib/api/doubts';
import { useAttachmentUploader } from '@/lib/api/uploads';
import { REPLY_MAX } from '@/lib/doubts';
import { errorMessage } from '@/lib/errors';
import { useSubmitShortcut } from '@/lib/use-submit-shortcut';
import { useToast } from '@/providers/toast-provider';

/**
 * Reply box for a doubt thread / quick reply. Staff get a "Mark as the answer" toggle (the contract marks answers
 * through `reply_doubt(p_is_answer)`). Ctrl/Cmd+Enter sends on web.
 */
export function ReplyComposer({ doubtId, courseId, staff, defaultAnswer = false, placeholder = 'Write a reply', autoFocus, onPosted }: { doubtId: string; courseId: string; staff: boolean; defaultAnswer?: boolean; placeholder?: string; autoFocus?: boolean; onPosted?: () => void }) {
  const toast = useToast();
  const reply = useReplyDoubt(doubtId);
  const up = useAttachmentUploader({ scope: 'doubt', ref: courseId });
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState(defaultAnswer);
  const [files, setFiles] = useState(false);
  const can = text.trim().length > 0 && !up.busy && !reply.isPending;

  const send = async () => {
    if (!can) return;
    try {
      await reply.mutateAsync({ body: text, isAnswer: staff && answer, attachmentIds: up.ids });
      setText('');
      up.reset();
      setFiles(false);
      toast.success(staff && answer ? 'Answer posted' : 'Reply posted');
      onPosted?.();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  useSubmitShortcut(text.trim().length > 0, () => void send());

  return (
    <View style={{ gap: 8 }}>
      {files || up.items.length > 0 ? <FilePickerRow items={up.items} onPick={up.add} onRemove={up.remove} label="Attachments" /> : null}
      <TextArea value={text} onChangeText={setText} placeholder={placeholder} minLines={2} maxLength={REPLY_MAX} accessibilityLabel="Reply text" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 8 }}>
        <IconButton icon={Paperclip} label={files ? 'Hide attachments' : 'Add attachment'} onPress={() => setFiles((f) => !f)} />
        {staff ? <Chip label="Mark as the answer" icon={CheckCheck} selected={answer} onPress={() => setAnswer((a) => !a)} /> : null}
        <View style={{ flexGrow: 1, flexBasis: 0, minWidth: 8 }} />
        <Button label={staff && answer ? 'Post answer' : 'Reply'} icon={Send} loading={reply.isPending} disabled={!can} onPress={() => void send()} />
      </View>
    </View>
  );
}

import { useRouter, type Href } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { Segmented, TextArea, TextField } from '@/components/ui/forms';
import { Button, Switch } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { rpc } from '@/lib/api/core';
import { errorMessage } from '@/lib/errors';
import { useToast } from '@/providers/toast-provider';

/** Ask a doubt about a course or one assignment (`ask_doubt`), then open it in the doubts area. */
export function AskDoubtSheet({ visible, onClose, courseId, assignmentId, assignmentTitle }: { visible: boolean; onClose: () => void; courseId: string; assignmentId?: string | null; assignmentTitle?: string }) {
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [vis, setVis] = useState<'private' | 'public'>('private');
  const [anon, setAnon] = useState(false);
  const m = useMutation({
    mutationFn: () => rpc<string>('ask_doubt', { p_course: courseId, p_assignment: assignmentId ?? null, p_question_ref: null, p_title: title.trim(), p_body: body.trim(), p_visibility: vis, p_anonymous: vis === 'public' && anon, p_attachment_ids: null }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['doubts'] }),
  });
  const valid = title.trim().length >= 3 && body.trim().length >= 5;
  const send = async () => {
    try {
      const id = await m.mutateAsync();
      toast.success('Doubt sent');
      setTitle('');
      setBody('');
      onClose();
      router.push({ pathname: '/doubt/[id]', params: { id } } as Href);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={assignmentTitle ? `Ask about ${assignmentTitle}` : 'Ask a doubt'}>
      <View style={{ gap: 12, padding: 10 }}>
        <TextField label="Title" value={title} onChangeText={setTitle} placeholder="What are you stuck on?" maxLength={160} required />
        <TextArea label="Details" value={body} onChangeText={setBody} placeholder="Describe the problem and what you tried" minLines={4} required />
        <Segmented
          accessibilityLabel="Who can see this"
          options={[
            { value: 'private', label: 'Only professor' },
            { value: 'public', label: 'Whole class' },
          ]}
          value={vis}
          onChange={setVis}
        />
        {vis === 'public' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Text variant="meta" color="text2" style={{ flex: 1 }}>
              Hide my name from classmates (your professor still sees it)
            </Text>
            <Switch value={anon} onValueChange={setAnon} accessibilityLabel="Ask anonymously" />
          </View>
        ) : null}
        <Button label="Send doubt" onPress={send} loading={m.isPending} disabled={!valid} full />
      </View>
    </Sheet>
  );
}

import { useState } from 'react';
import { View } from 'react-native';

import { TextField } from '@/components/ui/forms';
import { Button } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useJoinCourse } from '@/lib/api/posts';
import { errorCode, errorMessage } from '@/lib/errors';
import { useToast } from '@/providers/toast-provider';

/** Join with a code. In roster courses only students the professor added can join; the server explains otherwise. */
export function JoinCourseSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const join = useJoinCourse();
  const toast = useToast();
  const go = async () => {
    setErr(null);
    try {
      await join.mutateAsync(code);
      toast.success('You joined the course');
      setCode('');
      onClose();
    } catch (e) {
      setErr(errorCode(e) === 'not_on_roster' ? 'You are not on this class roster. Ask your professor to add the email or phone number you signed in with.' : errorMessage(e));
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Join a course">
      <View style={{ gap: 12, padding: 10 }}>
        <Text variant="meta" color="muted">
          Most courses add you automatically when you sign in with the email or phone your professor has on the roster. If your professor gave you a join code, enter it here.
        </Text>
        <TextField label="Join code" value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} code error={err} onSubmitEditing={go} maxLength={16} />
        <Button label="Join" onPress={go} loading={join.isPending} disabled={code.trim().length < 4} full />
      </View>
    </Sheet>
  );
}

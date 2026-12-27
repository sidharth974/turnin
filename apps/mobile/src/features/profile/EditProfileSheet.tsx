import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { TextField } from '@/components/ui/forms';
import { Button } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { AvatarPickerSheet } from '@/features/profile/AvatarPickerSheet';
import { useUpdateProfile } from '@/lib/api/profile';
import { errorMessage } from '@/lib/errors';
import { useToast } from '@/providers/toast-provider';
import type { MeRow as Me } from '@/types/db';

/** Edit name, roll number (students) and avatar. Saves through `update_profile`. */
export function EditProfileSheet({ visible, onClose, me }: { visible: boolean; onClose: () => void; me: Me }) {
  const update = useUpdateProfile();
  const toast = useToast();
  const [name, setName] = useState(me.full_name);
  const [roll, setRoll] = useState(me.roll_no ?? '');
  const [avatar, setAvatar] = useState<string | null>(me.avatar_code);
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<{ name?: string; roll?: string }>({});

  useEffect(() => {
    if (visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setName(me.full_name);
      setRoll(me.roll_no ?? '');
      setAvatar(me.avatar_code);
      setError({});
    }
  }, [visible, me.full_name, me.roll_no, me.avatar_code]);

  const save = async () => {
    const e: typeof error = {};
    if (name.trim().length < 2) e.name = 'Enter your full name.';
    if (me.role === 'student' && !roll.trim()) e.roll = 'Enter your roll number.';
    setError(e);
    if (Object.keys(e).length) return;
    try {
      await update.mutateAsync({ full_name: name.trim(), roll_no: me.role === 'student' ? roll.trim() : undefined, avatar_code: avatar ?? '' });
      toast.success('Profile updated');
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <Sheet visible={visible} onClose={onClose} title="Edit profile">
        <View style={{ gap: 16, padding: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Avatar name={name} code={avatar} size={64} />
            <Button label="Change avatar" variant="secondary" compact onPress={() => setPicker(true)} />
          </View>
          <TextField label="Full name" value={name} onChangeText={setName} autoCapitalize="words" error={error.name} required />
          {me.role === 'student' ? <TextField label="Roll number" value={roll} onChangeText={setRoll} autoCapitalize="characters" error={error.roll} required /> : null}
          <Button label="Save" full loading={update.isPending} onPress={() => void save()} />
        </View>
      </Sheet>
      <AvatarPickerSheet visible={picker} onClose={() => setPicker(false)} current={avatar} name={name} onPick={setAvatar} />
    </>
  );
}

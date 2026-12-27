import { BookOpen, GraduationCap } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { TextField } from '@/components/ui/forms';
import { ScreenScaffold } from '@/components/ui/layout';
import { Button, Card } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { AvatarPickerSheet } from '@/features/profile/AvatarPickerSheet';
import { useCompleteOnboarding } from '@/lib/api/profile';
import { encodeAvatar, randomAvatarSeed } from '@/lib/avatar-code';
import { signOut } from '@/lib/auth';
import { errorCode, errorMessage } from '@/lib/errors';
import { useAuth } from '@/providers/auth-provider';
import { useProfile } from '@/providers/profile-provider';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

type Pick = 'student' | 'professor';

function RoleCard({ role, selected, onPress }: { role: Pick; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const Icon = role === 'student' ? GraduationCap : BookOpen;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={role === 'student' ? 'I am a student' : 'I am a professor'}
      onPress={onPress}
      style={{ flex: 1, minWidth: 150, gap: 8, padding: 16, borderRadius: radius.feature, backgroundColor: selected ? colors.accentSoft : colors.surface2, borderWidth: 2, borderColor: selected ? colors.accentInk : 'transparent' }}>
      <Icon size={26} color={selected ? colors.accentInk : colors.text2} strokeWidth={1.7} />
      <Text variant="rowTitle" weight="bold">{role === 'student' ? 'Student' : 'Professor'}</Text>
      <Text variant="meta" color="muted">
        {role === 'student' ? 'Submit work, ask doubts, track grades.' : 'Create courses, assign work, review and grade.'}
      </Text>
    </Pressable>
  );
}

/** First-run profile setup. Handles the "email/phone not registered with an institution" and "professor approval pending" outcomes. */
export function OnboardingScreen() {
  const { session } = useAuth();
  const { claim, refetch } = useProfile();
  const toast = useToast();
  const onboard = useCompleteOnboarding();
  const meta = (session?.user.user_metadata ?? {}) as { full_name?: string; name?: string };
  const [role, setRole] = useState<Pick | null>(null);
  const [name, setName] = useState(meta.full_name ?? meta.name ?? '');
  const [roll, setRoll] = useState('');
  const [avatar, setAvatar] = useState<string | null>(() => encodeAvatar('lo', randomAvatarSeed()));
  const [picker, setPicker] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; roll?: string; role?: string }>({});
  const [notRegistered, setNotRegistered] = useState(false);

  const submit = async () => {
    const next: typeof errors = {};
    if (!role) next.role = 'Choose how you will use Turnin.';
    if (name.trim().length < 2) next.name = 'Enter your full name as it appears on your college records.';
    if (role === 'student' && !roll.trim()) next.roll = 'Enter your roll number.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setNotRegistered(false);
    try {
      await onboard.mutateAsync({ role: role!, full_name: name, roll_no: roll, avatar_code: avatar });
      await claim();
      refetch();
    } catch (e) {
      if (errorCode(e) === 'domain_not_allowed') setNotRegistered(true);
      else toast.error(errorMessage(e));
    }
  };

  return (
    <ScreenScaffold title="Set up your profile" width="narrow" footer={<Button label="Continue" full loading={onboard.isPending} onPress={() => void submit()} />}>
      <Text variant="body" color="muted">
        Two minutes, once. Your name and roll number are shown to your professors, so use your real details.
      </Text>

      {notRegistered ? (
        <Card variant="feature" accessibilityRole="alert" style={{ gap: 8 }}>
          <Text variant="rowTitle">We could not find your institution</Text>
          <Text variant="body" color="text2">
            Your email or phone number is not registered with an institution. Ask your professor to add your email or phone to the class roster, then tap Check again.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button label="Check again" compact onPress={() => void submit()} />
            <Button label="Sign out" variant="ghost" compact onPress={() => void signOut()} />
          </View>
        </Card>
      ) : null}

      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
          <RoleCard role="student" selected={role === 'student'} onPress={() => setRole('student')} />
          <RoleCard role="professor" selected={role === 'professor'} onPress={() => setRole('professor')} />
        </View>
        {errors.role ? (
          <Text variant="caption" color="danger" accessibilityRole="alert">
            {errors.role}
          </Text>
        ) : null}
        {role === 'professor' ? (
          <Text variant="caption" color="muted">
            Professor accounts are verified. If your email is not already on your institution&apos;s faculty list, an admin approves you before you can create courses.
          </Text>
        ) : null}
      </View>

      <TextField label="Full name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" textContentType="name" error={errors.name} required />
      {role === 'student' ? <TextField label="Roll number" value={roll} onChangeText={setRoll} autoCapitalize="characters" hint="Exactly as your professor has it on the class list." error={errors.roll} required /> : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={name} code={avatar} size={64} />
        <View style={{ flex: 1, alignItems: 'flex-start' }}>
          <Text size={12} weight="semibold" color="muted">
            Avatar
          </Text>
          <Button label="Change avatar" variant="secondary" compact onPress={() => setPicker(true)} />
        </View>
      </View>
      <AvatarPickerSheet visible={picker} onClose={() => setPicker(false)} current={avatar} name={name} onPick={setAvatar} />

      {role === 'student' ? (
        <Text variant="caption" color="muted">
          Not on a class list yet? Ask your professor to add your email or phone to the course roster. You will be added to your courses automatically.
        </Text>
      ) : null}
    </ScreenScaffold>
  );
}

import { ArrowLeft, Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/brand/logo';
import { Avatar } from '@/components/ui/avatar';
import { TextField } from '@/components/ui/forms';
import { useBreakpoint } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { Button, HAIRLINE } from '@/components/ui/primitives';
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

/** One outlined choice (radio). Hairline ring, a thicker dark ring and a check when selected. No icon bubble. */
function Choice({ role, selected, onPress }: { role: Pick; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={role === 'student' ? 'I am a student' : 'I am a professor'}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, borderRadius: radius.card, borderWidth: selected ? 1.5 : 1, borderColor: selected ? colors.text : colors.border, backgroundColor: selected ? colors.surface2 : 'transparent' }}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text size={16} weight="medium">
          {role === 'student' ? 'Student' : 'Professor'}
        </Text>
        <Text variant="meta" color="muted">
          {role === 'student' ? 'Submit work, ask doubts, track grades.' : 'Create courses, assign work, review and grade.'}
        </Text>
      </View>
      {selected ? <Check size={16} color={colors.text} strokeWidth={1.5} /> : null}
    </Pressable>
  );
}

/**
 * First-run profile setup in two calm steps: (1) how will you use Turnin, (2) your details. Handles the "email/phone not
 * registered with an institution" and "professor approval pending" outcomes.
 */
export function OnboardingScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useBreakpoint();
  const { session } = useAuth();
  const { claim, refetch } = useProfile();
  const toast = useToast();
  const onboard = useCompleteOnboarding();
  const meta = (session?.user.user_metadata ?? {}) as { full_name?: string; name?: string };
  const [step, setStep] = useState<1 | 2>(1);
  const [role, setRole] = useState<Pick | null>(null);
  const [name, setName] = useState(meta.full_name ?? meta.name ?? '');
  const [roll, setRoll] = useState('');
  const [avatar, setAvatar] = useState<string | null>(() => encodeAvatar('lo', randomAvatarSeed()));
  const [picker, setPicker] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; roll?: string; role?: string }>({});
  const [notRegistered, setNotRegistered] = useState(false);

  const next = () => {
    if (!role) {
      setErrors({ role: 'Choose how you will use Turnin.' });
      return;
    }
    setErrors({});
    setStep(2);
  };

  const submit = async () => {
    const e: typeof errors = {};
    if (!role) e.role = 'Choose how you will use Turnin.';
    if (name.trim().length < 2) e.name = 'Enter your full name as it appears on your college records.';
    if (role === 'student' && !roll.trim()) e.roll = 'Enter your roll number.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setNotRegistered(false);
    try {
      await onboard.mutateAsync({ role: role!, full_name: name, roll_no: roll, avatar_code: avatar });
      await claim();
      refetch();
    } catch (err) {
      if (errorCode(err) === 'domain_not_allowed') setNotRegistered(true);
      else toast.error(errorMessage(err));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + (isWide ? 28 : 20), paddingHorizontal: isWide ? 48 : 24, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Logo size={24} color={colors.accent} markColor={colors.onAccent} />
        <Text size={16} weight="medium" style={{ flex: 1 }}>
          Turnin
        </Text>
        <Text variant="meta" color="muted" accessibilityLabel={`Step ${step} of 2`}>
          {step} of 2
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: insets.bottom + 48 }} keyboardShouldPersistTaps="handled">
        <View style={{ width: '100%', maxWidth: 400, alignSelf: 'center', gap: 28 }}>
          {step === 1 ? (
            <>
              <FadeRise index={0}>
                <View style={{ gap: 12 }}>
                  <Text variant="screenTitle" accessibilityRole="header">
                    How will you use Turnin?
                  </Text>
                  <Text variant="body" color="muted">
                    Two minutes, once. Your name and roll number are shown to your professors, so use your real details.
                  </Text>
                </View>
              </FadeRise>
              <FadeRise index={1}>
                <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
                  <Choice role="student" selected={role === 'student'} onPress={() => setRole('student')} />
                  <Choice role="professor" selected={role === 'professor'} onPress={() => setRole('professor')} />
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
              </FadeRise>
              <FadeRise index={2}>
                <View style={{ gap: 8 }}>
                  <Button label="Continue" full onPress={next} />
                  <Button label="Sign out" variant="ghost" full onPress={() => void signOut()} />
                </View>
              </FadeRise>
            </>
          ) : (
            <>
              <FadeRise index={0}>
                <View style={{ gap: 12 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => setStep(1)} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
                    <ArrowLeft size={14} color={colors.muted} strokeWidth={1.5} />
                    <Text size={13} weight="medium" color="muted">
                      Back
                    </Text>
                  </Pressable>
                  <Text variant="screenTitle" accessibilityRole="header">
                    Your details
                  </Text>
                  <Text variant="body" color="muted">
                    {role === 'student' ? 'As they appear on your college records, so your professor can match you to the class list.' : 'As they appear on your institution records.'}
                  </Text>
                </View>
              </FadeRise>

              {notRegistered ? (
                <FadeRise index={0}>
                  <View accessibilityRole="alert" style={{ gap: 10, padding: 18, borderRadius: radius.card, borderWidth: HAIRLINE, borderColor: colors.border, backgroundColor: colors.surface2 }}>
                    <Text size={15} weight="medium">
                      We could not find your institution
                    </Text>
                    <Text variant="meta" color="muted">
                      Your email or phone number is not registered with an institution. Ask your professor to add your email or phone to the class roster, then tap Check again.
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <Button label="Check again" compact onPress={() => void submit()} />
                      <Button label="Sign out" variant="ghost" compact onPress={() => void signOut()} />
                    </View>
                  </View>
                </FadeRise>
              ) : null}

              <FadeRise index={1}>
                <View style={{ gap: 20 }}>
                  <TextField label="Full name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" textContentType="name" error={errors.name} required />
                  {role === 'student' ? <TextField label="Roll number" value={roll} onChangeText={setRoll} autoCapitalize="characters" hint="Exactly as your professor has it on the class list." error={errors.roll} required /> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <Avatar name={name} code={avatar} size={56} />
                    <View style={{ flex: 1, alignItems: 'flex-start', gap: 2 }}>
                      <Text size={13} weight="medium" color="text2">
                        Avatar
                      </Text>
                      <Button label="Change avatar" variant="secondary" compact onPress={() => setPicker(true)} />
                    </View>
                  </View>
                </View>
              </FadeRise>
              <AvatarPickerSheet visible={picker} onClose={() => setPicker(false)} current={avatar} name={name} onPick={setAvatar} />

              <FadeRise index={2}>
                <View style={{ gap: 16 }}>
                  <Button label="Finish" full loading={onboard.isPending} onPress={() => void submit()} />
                  {role === 'student' ? (
                    <Text variant="caption" color="muted" align="center">
                      Not on a class list yet? Ask your professor to add your email or phone to the course roster. You will be added to your courses automatically.
                    </Text>
                  ) : null}
                </View>
              </FadeRise>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

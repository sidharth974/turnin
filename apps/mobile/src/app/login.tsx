import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/brand/logo';
import { useBreakpoint } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { SignInForm } from '@/features/auth/SignInForm';
import { useTheme } from '@/theme/theme-provider';

/** Sign in: one calm centred column (logo, light heading, form), like the ElevenLabs sign-in. Same on every width. */
export default function LoginScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useBreakpoint();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + (isWide ? 28 : 20), paddingHorizontal: isWide ? 48 : 24, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Logo size={32} color={colors.accent} markColor={colors.onAccent} />
        <Text size={16} weight="medium">
          Turnin
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: insets.bottom + 48 }} keyboardShouldPersistTaps="handled">
        <View style={{ width: '100%', maxWidth: 380, alignSelf: 'center', gap: 32 }}>
          <FadeRise index={0}>
            <View style={{ gap: 12, alignItems: 'center' }}>
              <Text variant="screenTitle" align="center" accessibilityRole="header">
                Sign in to Turnin
              </Text>
              <Text variant="body" color="muted" align="center">
                Use your college email or phone. Your professor adds you to the class roster and your courses appear automatically.
              </Text>
            </View>
          </FadeRise>
          <FadeRise index={1}>
            <SignInForm />
          </FadeRise>
          <FadeRise index={2}>
            <Text variant="caption" color="muted" align="center">
              By continuing you agree that your submissions are visible to your professors and checked for originality.
            </Text>
          </FadeRise>
        </View>
      </ScrollView>
    </View>
  );
}

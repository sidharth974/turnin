import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthHero } from '@/components/brand/auth-hero';
import { Logo } from '@/components/brand/logo';
import { useBreakpoint } from '@/components/ui/layout';
import { FadeRise } from '@/components/ui/motion';
import { Note } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { SignInForm } from '@/features/auth/SignInForm';
import { useTheme } from '@/theme/theme-provider';

export default function LoginScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useBreakpoint();

  const form = (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
      <View style={{ width: '100%', maxWidth: 400, alignSelf: 'center', gap: 20 }}>
        <FadeRise index={0}>
          <View style={{ gap: 14 }}>
            <Logo size={48} />
            <Text variant="screenTitle" accessibilityRole="header">
              Turn in your work, calmly.
            </Text>
            <Text variant="body" color="muted">
              Sign in with your email or phone. Your professor or tutor adds you to the class roster; your courses appear automatically.
            </Text>
          </View>
        </FadeRise>
        <FadeRise index={2}>
          <SignInForm />
        </FadeRise>
        <FadeRise index={3}>
          <Note align="center">By continuing you agree that your submissions are visible to your professors and checked for originality.</Note>
        </FadeRise>
      </View>
    </ScrollView>
  );

  if (!isWide) return <View style={{ flex: 1, backgroundColor: colors.bg }}>{form}</View>;
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
      <View style={{ flex: 1, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <AuthHero />
      </View>
      <View style={{ flex: 1 }}>{form}</View>
    </View>
  );
}

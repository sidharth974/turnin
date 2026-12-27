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
import { courseColors } from '@/theme/tokens';

const HERO_BLUE = courseColors.light.blue.solid;
/** The four Classroom-style colour dots used as a brand motif. */
const DOTS = ['#FFFFFF', courseColors.light.red.solid, courseColors.light.amber.solid, courseColors.light.green.solid];

function Dots() {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: 6 }}>
      {DOTS.map((c) => (
        <View key={c} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c }} />
      ))}
    </View>
  );
}

export default function LoginScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide } = useBreakpoint();

  const form = (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, paddingTop: isWide ? insets.top + 24 : 28, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
      <View style={{ width: '100%', maxWidth: 400, alignSelf: 'center', gap: 24 }}>
        <FadeRise index={0}>
          <View style={{ gap: 12 }}>
            {isWide ? <Logo size={44} color={colors.accent} /> : null}
            <Text variant="screenTitle" accessibilityRole="header">
              Sign in to Turnin
            </Text>
            <Text variant="body" color="muted">
              Use your college email or phone. Your professor adds you to the class roster and your courses appear automatically.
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

  if (!isWide) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ backgroundColor: HERO_BLUE, paddingTop: insets.top + 20, paddingBottom: 24, paddingHorizontal: 24, gap: 12, overflow: 'hidden' }}>
          <View pointerEvents="none" style={{ position: 'absolute', right: -40, top: -40, width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.12)' }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ backgroundColor: '#FFFFFF', borderRadius: 12, padding: 3 }}>
              <Logo size={32} color={HERO_BLUE} />
            </View>
            <Text size={22} weight="bold" style={{ color: '#FFFFFF' }}>
              Turnin
            </Text>
          </View>
          <Text size={15} weight="medium" style={{ color: '#FFFFFF', opacity: 0.95 }}>
            Assignments, deadlines and grades in one place.
          </Text>
        </View>
        {form}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
      <View style={{ flex: 1, backgroundColor: HERO_BLUE, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 36, overflow: 'hidden' }}>
        <View pointerEvents="none" style={{ position: 'absolute', left: -80, top: -80, width: 280, height: 280, borderRadius: 140, backgroundColor: 'rgba(255,255,255,0.1)' }} />
        <View pointerEvents="none" style={{ position: 'absolute', right: -60, bottom: -90, width: 320, height: 320, borderRadius: 160, backgroundColor: 'rgba(255,255,255,0.1)' }} />
        <View style={{ gap: 12, alignItems: 'center', maxWidth: 520 }}>
          <Dots />
          <Text size={34} lineHeight={40} weight="bold" align="center" style={{ color: '#FFFFFF' }}>
            Turn in your work, on time.
          </Text>
          <Text size={16} align="center" style={{ color: '#FFFFFF', opacity: 0.92 }}>
            Every course, deadline and grade in one calm place.
          </Text>
        </View>
        <AuthHero />
      </View>
      <View style={{ flex: 1 }}>{form}</View>
    </View>
  );
}

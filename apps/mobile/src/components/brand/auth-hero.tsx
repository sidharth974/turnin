import { BadgeCheck, Check, Clock } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';

import { FadeRise, USE_NATIVE_DRIVER, useReducedMotion } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** One drifting sample card. */
function Float({ delay, amp, children }: { delay: number; amp: number; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 3200, delay, easing: Easing.inOut(Easing.sin), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(t, { toValue: 0, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, delay, reduce]);
  return <Animated.View style={{ transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -amp] }) }] }}>{children}</Animated.View>;
}

function Sample({ title, meta, icon: Icon, tone, label }: { title: string; meta: string; icon: typeof Check; tone: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ backgroundColor: colors.surface, borderRadius: radius.card, padding: 16, gap: 10, width: 280, shadowColor: '#1B1A17', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 3 }}>
      <Text variant="rowTitle" numberOfLines={1}>
        {title}
      </Text>
      <Text variant="meta" color="muted">
        {meta}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: `${tone}1F`, paddingVertical: 4, paddingHorizontal: 10, borderRadius: radius.pill }}>
        <Icon size={14} color={tone} strokeWidth={2.2} />
        <Text size={12} weight="semibold" style={{ color: tone }}>
          {label}
        </Text>
      </View>
    </View>
  );
}

/** Decorative login hero: three assignment cards that rise in and drift gently. Hidden from screen readers. */
export function AuthHero() {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 14, alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <FadeRise index={0}>
        <Float delay={0} amp={6}>
          <Sample title="Data Structures: Lab 4" meta="Binary trees, due Friday 11:59 PM" icon={Clock} tone={colors.status.late} label="Due in 3h" />
        </Float>
      </FadeRise>
      <FadeRise index={2} style={{ marginLeft: 36 }}>
        <Float delay={600} amp={8}>
          <Sample title="Essay: The Printing Press" meta="Submitted Monday, 9:42 AM" icon={Check} tone={colors.status.submitted} label="Submitted" />
        </Float>
      </FadeRise>
      <FadeRise index={4} style={{ marginRight: 36 }}>
        <Float delay={1200} amp={5}>
          <Sample title="Calculus: Quiz 2" meta="Graded with feedback" icon={BadgeCheck} tone={colors.status.graded} label="Graded 18/20" />
        </Float>
      </FadeRise>
    </View>
  );
}

import { BadgeCheck, Check, Clock } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';

import { FadeRise, USE_NATIVE_DRIVER, useReducedMotion } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { courseColors, radius, type CourseColorId } from '@/theme/tokens';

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

function Sample({ title, meta, icon: Icon, color, label }: { title: string; meta: string; icon: typeof Check; color: CourseColorId; label: string }) {
  const { name } = useTheme();
  const c = courseColors[name][color];
  const fg = c.onSolid;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ backgroundColor: c.solid, borderRadius: radius.feature, paddingHorizontal: 20, paddingVertical: 18, gap: 10, width: 320, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', right: -30, top: -40, width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(255,255,255,0.14)' }} />
      <Text size={18} lineHeight={24} weight="bold" numberOfLines={1} style={{ color: fg }}>
        {title}
      </Text>
      <Text size={13} weight="medium" numberOfLines={1} style={{ color: fg, opacity: 0.92 }}>
        {meta}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: fg === '#FFFFFF' ? 'rgba(255,255,255,0.22)' : 'rgba(32,33,36,0.12)', paddingVertical: 4, paddingHorizontal: 10, borderRadius: radius.pill }}>
        <Icon size={14} color={fg} strokeWidth={2.2} />
        <Text size={12} weight="semibold" style={{ color: fg }}>
          {label}
        </Text>
      </View>
    </View>
  );
}

/** Decorative login hero: three Classroom-style course bands that rise in and drift gently. Hidden from screen readers. */
export function AuthHero() {
  return (
    <View style={{ gap: 16, alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <FadeRise index={0}>
        <Float delay={0} amp={6}>
          <Sample title="Data Structures" meta="Lab 4: Binary trees, due Friday" icon={Clock} color="amber" label="Due in 3h" />
        </Float>
      </FadeRise>
      <FadeRise index={2} style={{ marginLeft: 48 }}>
        <Float delay={600} amp={8}>
          <Sample title="Modern History" meta="Essay: The Printing Press" icon={Check} color="green" label="Submitted" />
        </Float>
      </FadeRise>
      <FadeRise index={4} style={{ marginRight: 48 }}>
        <Float delay={1200} amp={5}>
          <Sample title="Calculus II" meta="Quiz 2, graded with feedback" icon={BadgeCheck} color="pink" label="Graded 18/20" />
        </Float>
      </FadeRise>
    </View>
  );
}

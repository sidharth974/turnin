import { CircleAlert, Inbox, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { USE_NATIVE_DRIVER, useReducedMotion } from '@/components/ui/motion';
import { Button, useBleedInset } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { errorMessage } from '@/lib/errors';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** Friendly empty list / empty tab. Always say what the area is for and what to do next (`action`). Quiet: a small line icon, no bubble. */
export function EmptyState({ title, message, icon: Icon = Inbox, action, compact }: { title: string; message?: string; icon?: LucideIcon; action?: ReactNode; compact?: boolean }) {
  const { colors } = useTheme();
  const inset = useBleedInset();
  return (
    <View accessibilityRole="summary" style={{ alignItems: 'center', paddingVertical: compact ? 24 : 48, paddingHorizontal: 24 + inset, gap: 8 }}>
      <Icon size={20} color={colors.muted} strokeWidth={1.5} />
      <Text size={18} lineHeight={26} weight="regular" align="center" accessibilityRole="header" style={{ marginTop: 4 }}>
        {title}
      </Text>
      {message ? (
        <Text variant="meta" color="muted" align="center" style={{ maxWidth: 360 }}>
          {message}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: 12 }}>{action}</View> : null}
    </View>
  );
}

/** Failed load. Pass the thrown `error` (or a `message`) and `onRetry` (usually `query.refetch`). */
export function ErrorState({ error, message, onRetry }: { error?: unknown; message?: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  const inset = useBleedInset();
  return (
    <View accessibilityRole="alert" style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 + inset, gap: 8 }}>
      <CircleAlert size={16} color={colors.danger} strokeWidth={1.5} />
      <Text size={18} lineHeight={26} weight="regular" align="center" style={{ marginTop: 4 }}>
        Something went wrong
      </Text>
      <Text variant="meta" color="muted" align="center" style={{ maxWidth: 360 }}>
        {message ?? errorMessage(error)}
      </Text>
      {onRetry ? (
        <View style={{ marginTop: 12 }}>
          <Button label="Try again" variant="secondary" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} style={{ padding: 32, alignItems: 'center' }}>
      <ActivityIndicator color={colors.muted} />
    </View>
  );
}

/** Pulsing placeholder block. Compose several to mimic the final layout. */
export function Skeleton({ width = '100%', height = 16, round = radius.thumb, style }: { width?: DimensionValue; height?: number; round?: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(t, { toValue: 0, duration: 1000, easing: Easing.inOut(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, reduce]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: round, backgroundColor: colors.surface2, opacity: reduce ? 0.8 : t.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }, style]}
    />
  );
}

/** List placeholder: `count` rows with an avatar-sized lead and two text lines. */
export function SkeletonRows({ count = 4 }: { count?: number }) {
  const inset = useBleedInset();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ paddingVertical: 4, paddingHorizontal: inset }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 10 }}>
          <Skeleton width={32} height={32} round={16} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width={`${62 - (i % 3) * 8}%`} height={14} />
            <Skeleton width={`${38 + (i % 2) * 10}%`} height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Standard list/detail states in one place:
 * `<QueryBoundary q={query} isEmpty={(d) => d.length === 0} empty={<EmptyState .../>} skeleton={<SkeletonRows/>}>{(data) => ...}</QueryBoundary>`
 */
export function QueryBoundary<T>({
  q,
  children,
  isEmpty,
  empty,
  skeleton,
}: {
  q: { data: T | undefined; isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  children: (data: T) => ReactNode;
  isEmpty?: (data: T) => boolean;
  empty?: ReactNode;
  skeleton?: ReactNode;
}) {
  if (q.isLoading) return <>{skeleton ?? <SkeletonRows />}</>;
  if (q.isError && q.data === undefined) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.data === undefined) return <>{skeleton ?? <SkeletonRows />}</>;
  if (isEmpty?.(q.data)) return <>{empty ?? <EmptyState title="Nothing here yet" />}</>;
  return <>{children(q.data)}</>;
}

import { useRouter } from 'expo-router';
import { CalendarRange, ChevronRight } from 'lucide-react-native';
import { View } from 'react-native';

import { Skeleton } from '@/components/ui/feedback';
import { Card } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useWeeklyRecap } from '@/lib/api/notifications';
import { parseWeeklyRecap } from '@/lib/engagement';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** Compact "Your week" card (top three stats from `weekly_recap()`); tap opens `/weekly-recap`. Hidden when there is nothing to recap. */
export function WeeklyRecapCard() {
  const router = useRouter();
  const { colors } = useTheme();
  const q = useWeeklyRecap();
  if (q.isLoading) return <Skeleton height={96} round={radius.card} />;
  if (!q.data) return null;
  const recap = parseWeeklyRecap(q.data);
  if (recap.empty) return null;
  const top = recap.stats.slice(0, 3);
  return (
    <Card onPress={() => router.push('/weekly-recap')} accessibilityLabel={`Your week. ${top.map((s) => `${s.label} ${s.value}`).join(', ')}. Open the weekly recap`} style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <CalendarRange size={18} color={colors.accentInk} strokeWidth={1.9} />
        <Text size={14} weight="semibold" style={{ flex: 1 }}>
          Your week
        </Text>
        <ChevronRight size={18} color={colors.muted} strokeWidth={1.8} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {top.map((s) => (
          <View key={s.key} style={{ flex: 1, gap: 2 }}>
            <Text size={20} weight="bold">
              {s.value}
            </Text>
            <Text variant="caption" color="muted">
              {s.label}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

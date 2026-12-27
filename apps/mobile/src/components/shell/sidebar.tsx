import { View } from 'react-native';

import { NavContent } from '@/components/shell/nav-content';
import type { NavRole } from '@/components/shell/nav';
import { HAIRLINE } from '@/components/ui/primitives';
import { useTheme } from '@/theme/theme-provider';

export const SIDEBAR_WIDTH = 248;

/** Persistent left navigation for wide screens: the same `NavContent` as the narrow drawer. */
export function Sidebar({ role }: { role: NavRole }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: SIDEBAR_WIDTH, backgroundColor: colors.bg, borderRightWidth: HAIRLINE, borderRightColor: colors.divider }}>
      <NavContent role={role} />
    </View>
  );
}

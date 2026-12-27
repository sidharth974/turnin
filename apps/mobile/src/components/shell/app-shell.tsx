import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';

import { shellRoleFor } from '@/components/shell/nav';
import { Sidebar } from '@/components/shell/sidebar';
import { ShellContext, useBreakpoint } from '@/components/ui/layout';
import { useProfile } from '@/providers/profile-provider';
import { useTour } from '@/providers/tour-provider';
import { useTheme } from '@/theme/theme-provider';

/**
 * Wraps every signed-in route. Wide (>= 900 px): sidebar + content. Narrow: just content (tab bars are rendered by the
 * role layouts). Also kicks off the first-run tour.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const { isWide } = useBreakpoint();
  const { me } = useProfile();
  const tour = useTour();
  useEffect(() => {
    if (me) tour.startIfNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id]);
  const role = shellRoleFor(me?.role);
  return (
    <ShellContext.Provider value={{ tabBar: !isWide, sidebar: isWide }}>
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
        {isWide ? <Sidebar role={role} /> : null}
        <View style={{ flex: 1 }}>{children}</View>
      </View>
    </ShellContext.Provider>
  );
}

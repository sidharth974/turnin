import { usePathname } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { NavContent } from '@/components/shell/nav-content';
import { shellRoleFor } from '@/components/shell/nav';
import { Sidebar } from '@/components/shell/sidebar';
import { Drawer } from '@/components/ui/drawer';
import { ShellContext, useBreakpoint } from '@/components/ui/layout';
import { previewFlag } from '@/lib/preview-flags';
import { useProfile } from '@/providers/profile-provider';
import { useTour } from '@/providers/tour-provider';
import { useTheme } from '@/theme/theme-provider';

/**
 * Wraps every signed-in route. Wide (>= 900 px): persistent sidebar + content. Narrow: content with a top bar (see
 * ScreenScaffold) whose hamburger opens the LEFT drawer, which carries the same navigation as the sidebar.
 * Also kicks off the first-run tour.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const { isWide } = useBreakpoint();
  const { me } = useProfile();
  const tour = useTour();
  const path = usePathname();
  const [navOpen, setNavOpen] = useState(false);
  useEffect(() => {
    if (me) tour.startIfNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id]);
  useEffect(() => {
    setNavOpen(false); // eslint-disable-line react-hooks/set-state-in-effect
  }, [path]);
  useEffect(() => {
    if (previewFlag('drawer', 'left')) setNavOpen(true); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);
  const role = shellRoleFor(me?.role);
  const ctx = useMemo(() => ({ tabBar: false, sidebar: isWide, openNav: isWide ? undefined : () => setNavOpen(true) }), [isWide]);
  return (
    <ShellContext.Provider value={ctx}>
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
        {isWide ? <Sidebar role={role} /> : null}
        <View style={{ flex: 1 }}>{children}</View>
      </View>
      {isWide ? null : (
        <Drawer visible={navOpen} onClose={() => setNavOpen(false)} side="left" bare>
          <NavContent role={role} onNavigate={() => setNavOpen(false)} onCollapse={() => setNavOpen(false)} />
        </Drawer>
      )}
    </ShellContext.Provider>
  );
}

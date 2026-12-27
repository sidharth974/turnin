import { Redirect, Stack } from 'expo-router';

import { AppShell } from '@/components/shell/app-shell';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';

/**
 * Everything behind sign-in. Wraps all routes in the AppShell (sidebar on wide screens). The role layouts
 * (`student/_layout`, `prof/_layout`) provide the tab bars.
 */
export default function AppLayout() {
  const { colors } = useTheme();
  const { me } = useProfile();
  if (!me) return <Redirect href="/" />;
  return (
    <AppShell>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="student" options={{ animation: 'fade' }} />
        <Stack.Screen name="prof" options={{ animation: 'fade' }} />
      </Stack>
    </AppShell>
  );
}

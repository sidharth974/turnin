import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppDialogHost } from '@/components/ui/dialog';
import { registerForPush, usePushLinks } from '@/lib/push';
import { queryClient } from '@/lib/query';
import { UpdateBanner } from '@/components/update-banner';
import { useApkUpdatePrompt } from '@/lib/app-update';
import { useAutoUpdate } from '@/lib/updates';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { ProfileProvider, useProfile } from '@/providers/profile-provider';
import { ToastProvider } from '@/providers/toast-provider';
import { TourProvider } from '@/providers/tour-provider';
import { ThemeProvider, useTheme } from '@/theme/theme-provider';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootStack() {
  const { colors, name } = useTheme();
  const { session, loading: authLoading } = useAuth();
  const { me, loading, error } = useProfile();

  const ready = !authLoading && !(session && loading);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Keep this device's push token fresh for active users (native only; no-op elsewhere).
  const pushOn = !!me && me.status === 'active';
  useEffect(() => {
    if (pushOn) registerForPush().catch(() => {});
  }, [pushOn]);

  usePushLinks(pushOn);

  if (!ready) return null;

  const signedIn = !!session;
  const failed = signedIn && !me && !!error;
  const needsOnboarding = signedIn && !me && !error;
  const blocked = signedIn && !!me && me.role !== 'admin' && me.status !== 'active';
  const inApp = signedIn && !!me && !blocked;

  return (
    <>
      <StatusBar style={name === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="auth-callback" />
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" />
        </Stack.Protected>
        <Stack.Protected guard={failed}>
          <Stack.Screen name="profile-error" />
        </Stack.Protected>
        <Stack.Protected guard={needsOnboarding}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={blocked}>
          <Stack.Screen name="pending" />
        </Stack.Protected>
        <Stack.Protected guard={inApp}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useAutoUpdate();
  useApkUpdatePrompt();
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  if (!fontsLoaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <ToastProvider>
                <ProfileProvider>
                  <TourProvider>
                    <RootStack />
                  </TourProvider>
                  <AppDialogHost />
                  <UpdateBanner />
                </ProfileProvider>
              </ToastProvider>
            </AuthProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

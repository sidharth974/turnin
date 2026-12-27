import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Loading } from '@/components/ui/feedback';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/theme/theme-provider';

/**
 * OAuth / magic-link redirect target (`turnin://auth-callback?code=...`, or `<origin>/auth-callback` on web). The code is
 * exchanged by supabase-js (web: detectSessionInUrl; native: lib/auth.ts); this screen waits for the session and
 * hands over to the route guards.
 */
export default function AuthCallback() {
  const { colors } = useTheme();
  const { session, loading } = useAuth();
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setTimedOut(true), 10_000);
    return () => clearTimeout(id);
  }, []);
  if (session) return <Redirect href="/" />;
  if (timedOut && !loading) return <Redirect href="/login" />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      <Loading label="Signing you in" />
      <Text variant="meta" color="muted">
        Signing you in...
      </Text>
    </View>
  );
}

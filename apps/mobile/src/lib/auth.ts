import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { invokeFn, normalizeError } from '@/lib/api/core';
import { webAuthRedirect } from '@/lib/auth-redirect';
import { unregisterPush } from '@/lib/push';
import { queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

/** Where OAuth / magic links return to (`turnin://auth-callback` natively, `<origin>/auth-callback` on web). */
export const authRedirectUrl = () =>
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? webAuthRedirect(window.location.origin, process.env.EXPO_BASE_URL)
    : Linking.createURL('auth-callback');

/** OAuth via Supabase (PKCE): in-app browser session on native, full-page redirect on web. */
async function signInWithOAuth(provider: 'google' | 'apple'): Promise<void> {
  const redirectTo = authRedirectUrl();
  if (Platform.OS === 'web') {
    // detectSessionInUrl exchanges the returned code when the page reloads at /auth-callback.
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) throw normalizeError(error);
    return;
  }
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw normalizeError(error);
  if (!data.url) throw normalizeError({ message: 'No OAuth URL returned' });

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return; // cancelled / dismissed

  const url = new URL(result.url);
  const authError = url.searchParams.get('error_description') ?? url.searchParams.get('error');
  if (authError) throw normalizeError({ message: authError });
  const code = url.searchParams.get('code');
  if (!code) throw normalizeError({ message: 'Sign-in returned no auth code' });
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw normalizeError(exchangeError);
}

export const signInWithGoogle = () => signInWithOAuth('google');

/** Native Apple sheet on iOS only; the button is hidden elsewhere. */
export const isNativeAppleSignIn = () => Platform.OS === 'ios';

export async function signInWithApple(): Promise<void> {
  if (!isNativeAppleSignIn()) return signInWithOAuth('apple');
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
    if (!credential.identityToken) throw normalizeError({ message: 'Apple sign-in returned no identity token' });
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken });
    if (error) throw normalizeError(error);
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return;
    throw e;
  }
}

/** Sends a one-time code to the email address (also creates the account on first use). */
export async function sendEmailCode(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true, emailRedirectTo: authRedirectUrl() } });
  if (error) throw normalizeError(error);
}
export async function verifyEmailCode(email: string, code: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
  if (error) throw normalizeError(error);
}

/**
 * Phone one-time code (SMS). The operator must configure an SMS provider (Twilio, MessageBird, Vonage, ...) in
 * Supabase Auth > Providers > Phone; without it these calls fail with a "phone provider" error.
 * `phone` must be E.164 (`+919876543210`), see `normalizePhone` in lib/roster.ts.
 */
export async function sendPhoneCode(phone: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: true } });
  if (error) throw normalizeError(error);
}
export async function verifyPhoneCode(phone: string, code: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({ phone, token: code.trim(), type: 'sms' });
  if (error) throw normalizeError(error);
}

export async function signOut(): Promise<void> {
  await unregisterPush();
  await supabase.auth.signOut();
  queryClient.clear();
}

/** Deletes the caller's Turnin data (and the auth user when they have no other app data), then signs out. */
export async function deleteAccount(): Promise<void> {
  await invokeFn('turnin-delete-account', {});
  await signOut();
}

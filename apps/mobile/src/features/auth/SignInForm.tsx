import * as AppleAuthentication from 'expo-apple-authentication';
import { ChevronDown, Mail, Phone } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, HAIRLINE } from '@/components/ui/primitives';
import { Segmented, TextField } from '@/components/ui/forms';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { COUNTRIES, DEFAULT_COUNTRY, type Country } from '@/lib/countries';
import { errorMessage } from '@/lib/errors';
import { isNativeAppleSignIn, sendEmailCode, sendPhoneCode, signInWithApple, signInWithGoogle, verifyEmailCode, verifyPhoneCode } from '@/lib/auth';
import { normalizeEmail, normalizePhone } from '@/lib/roster';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius, TOUCH } from '@/theme/tokens';

type Method = 'email' | 'phone';
const RESEND_SECONDS = 30;

/** Email / phone one-time-code sign-in plus Google (everywhere) and Apple (iOS). */
export function SignInForm() {
  const { colors, name } = useTheme();
  const toast = useToast();
  const [method, setMethod] = useState<Method>('email');
  const [step, setStep] = useState<'enter' | 'verify'>('enter');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [picker, setPicker] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'send' | 'verify' | 'google' | 'apple' | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const target = method === 'email' ? normalizeEmail(email) : normalizePhone(phone, country.dial);
  const disabled = !isSupabaseConfigured || !!busy;

  const send = async () => {
    if (!target) {
      setError(method === 'email' ? 'Enter a valid email address.' : 'Enter a valid phone number.');
      return;
    }
    setError(null);
    setBusy('send');
    try {
      if (method === 'email') await sendEmailCode(target);
      else await sendPhoneCode(target);
      setStep('verify');
      setCode('');
      setCooldown(RESEND_SECONDS);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const verify = async (value = code) => {
    if (!target || value.trim().length < 6) {
      setError('Enter the code from your message.');
      return;
    }
    setError(null);
    setBusy('verify');
    try {
      if (method === 'email') await verifyEmailCode(target, value);
      else await verifyPhoneCode(target, value);
      // The session listener routes onward.
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  };

  const oauth = async (kind: 'google' | 'apple') => {
    setError(null);
    setBusy(kind);
    try {
      await (kind === 'google' ? signInWithGoogle() : signInWithApple());
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  if (step === 'verify') {
    return (
      <View style={{ gap: 16 }}>
        <Text variant="body" color="muted">
          We sent a code to{' '}
          <Text variant="body" weight="semibold">
            {target}
          </Text>
          .
        </Text>
        <TextField
          label="One-time code"
          value={code}
          onChangeText={(v) => {
            const digits = v.replace(/\D/g, '').slice(0, 8);
            setCode(digits);
            if (digits.length === 8 && !busy) void verify(digits);   // the project sends 8-digit codes; shorter codes use the button
          }}
          inputMode="numeric"
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={8}
          code
          error={error}
          onSubmitEditing={() => void verify()}
        />
        <Button label="Verify and continue" full loading={busy === 'verify'} disabled={code.length < 6} onPress={() => void verify()} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable accessibilityRole="button" onPress={() => { setStep('enter'); setError(null); }} style={{ minHeight: TOUCH, justifyContent: 'center' }}>
            <Text size={14} weight="medium" color="text2">
              {method === 'email' ? 'Change email' : 'Change number'}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={cooldown > 0 || !!busy} onPress={() => void send()} style={{ minHeight: TOUCH, justifyContent: 'center', opacity: cooldown > 0 ? 0.6 : 1 }}>
            <Text size={14} weight="medium" color="text2">
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 20 }}>
      <Segmented
        accessibilityLabel="Sign in method"
        value={method}
        onChange={(m) => {
          setMethod(m);
          setError(null);
        }}
        options={[
          { value: 'email', label: 'Email' },
          { value: 'phone', label: 'Phone' },
        ]}
      />
      {method === 'email' ? (
        <TextField
          label="Email"
          placeholder="you@example.com"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          inputMode="email"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          leadingIcon={Mail}
          error={error}
          returnKeyType="go"
          onSubmitEditing={() => void send()}
        />
      ) : (
        <TextField
          label="Mobile number"
          placeholder="98765 43210"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          inputMode="tel"
          autoComplete="tel"
          leadingIcon={Phone}
          error={error}
          returnKeyType="go"
          onSubmitEditing={() => void send()}
          trailing={
            <Pressable accessibilityRole="button" accessibilityLabel={`Country code ${country.dial}, change`} onPress={() => setPicker(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: TOUCH, paddingLeft: 8 }}>
              <Text size={14} weight="medium">
                {country.dial}
              </Text>
              <ChevronDown size={14} color={colors.muted} strokeWidth={1.5} />
            </Pressable>
          }
        />
      )}
      <Button label="Send code" full loading={busy === 'send'} disabled={disabled} onPress={() => void send()} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, height: HAIRLINE, backgroundColor: colors.divider }} />
        <Text variant="caption" color="muted">
          or
        </Text>
        <View style={{ flex: 1, height: HAIRLINE, backgroundColor: colors.divider }} />
      </View>

      <Button label="Continue with Google" variant="secondary" full loading={busy === 'google'} disabled={disabled} onPress={() => void oauth('google')} />
      {isNativeAppleSignIn() ? (
        <View style={{ borderRadius: radius.pill, overflow: 'hidden', opacity: disabled ? 0.5 : 1 }}>
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={name === 'dark' ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={radius.pill}
            style={{ height: TOUCH }}
            onPress={() => (disabled ? undefined : void oauth('apple'))}
          />
        </View>
      ) : null}

      {!isSupabaseConfigured ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          This build has no server configured (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY).
        </Text>
      ) : null}

      <Sheet visible={picker} onClose={() => setPicker(false)} title="Country code">
        {COUNTRIES.map((c) => (
          <SheetAction
            key={c.iso}
            label={`${c.name}  ${c.dial}`}
            selected={c.iso === country.iso}
            onPress={() => {
              setCountry(c);
              setPicker(false);
            }}
          />
        ))}
      </Sheet>
    </View>
  );
}

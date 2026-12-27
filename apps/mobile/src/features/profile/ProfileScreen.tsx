import { Bell, CalendarRange, Check, CircleHelp, Flame, GraduationCap, LogOut, Moon, Palette, Pencil, Play, Scale, Shield, Sun, SunMoon, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { confirm } from '@/components/ui/dialog';
import { ScreenScaffold, Row, Section } from '@/components/ui/layout';
import { Button } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { EditProfileSheet } from '@/features/profile/EditProfileSheet';
import { useUpdateProfile } from '@/lib/api/profile';
import { deleteAccount, signOut } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { APP_VERSION } from '@/lib/version';
import { useProfile } from '@/providers/profile-provider';
import { useToast } from '@/providers/toast-provider';
import { useTour } from '@/providers/tour-provider';
import { useRouter } from 'expo-router';
import { useTheme, type ThemePref } from '@/theme/theme-provider';
import { ACCENT_IDS, accentThemes, buildPalette, type AccentId } from '@/theme/tokens';

const MODES: { value: ThemePref; label: string; subtitle: string; icon: typeof Sun }[] = [
  { value: 'system', label: 'System', subtitle: 'Follow your device setting', icon: SunMoon },
  { value: 'light', label: 'Light', subtitle: 'Clean and bright (default)', icon: Sun },
  { value: 'dark', label: 'Dark', subtitle: 'Easy on the eyes at night', icon: Moon },
];

/** Profile tab for both roles: identity, theme, accent, edit profile, tour, sign out, delete account, about. */
export function ProfileScreen() {
  const { colors, pref, setPref, accent, setAccent, name: mode } = useTheme();
  const { me } = useProfile();
  const update = useUpdateProfile();
  const toast = useToast();
  const tour = useTour();
  const router = useRouter();
  const [sheet, setSheet] = useState<'mode' | 'accent' | 'edit' | null>(null);
  const [deleting, setDeleting] = useState(false);

  if (!me) return null;
  const roleLabel = me.role === 'student' ? 'Student' : me.role === 'admin' ? 'Admin' : 'Professor';

  const chooseMode = (p: ThemePref) => {
    setPref(p);
    update.mutate({ theme_pref: p });
    setSheet(null);
  };
  const chooseAccent = (a: AccentId) => {
    setAccent(a);
    update.mutate({ accent_theme: a });
    setSheet(null);
  };

  const onDelete = async () => {
    const ok = await confirm('Delete your account?', 'This removes your profile, course memberships, submissions and files from Turnin. It cannot be undone.', { confirmLabel: 'Delete account', destructive: true });
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteAccount();
    } catch (e) {
      toast.error(errorMessage(e));
      setDeleting(false);
    }
  };

  return (
    <ScreenScaffold title="Profile" tabRoot width="narrow">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Avatar name={me.full_name} code={me.avatar_code} size={72} />
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <Text size={20} lineHeight={26} weight="bold" numberOfLines={2} accessibilityRole="header">
            {me.full_name}
          </Text>
          <Text variant="meta" color="muted" numberOfLines={2}>
            {[roleLabel, me.institution_name, me.role === 'student' && me.roll_no ? `Roll ${me.roll_no}` : null].filter(Boolean).join(' · ')}
          </Text>
          {me.email ? (
            <Text variant="caption" color="muted" numberOfLines={1}>
              {me.email}
            </Text>
          ) : null}
        </View>
        <Button label="Edit" icon={Pencil} variant="secondary" compact onPress={() => setSheet('edit')} />
      </View>

      {me.role === 'student' ? (
        <Section title="Your streak">
          <Row icon={Flame} color="orange" title={`${me.streak_current}-day on-time streak`} secondary={`Best: ${me.streak_best} days. Submit before the deadline to keep it going.`} />
        </Section>
      ) : null}

      <Section title="Help and updates">
        <Row icon={Bell} color="blue" title="Notifications" secondary="Reminders, grades and replies" onPress={() => router.push('/notifications')} />
        <Row icon={CircleHelp} color="amber" title="Doubts" secondary={me.role === 'student' ? 'Ask your professor, see your questions' : 'Your inbox of student questions'} onPress={() => router.push('/doubts')} />
        <Row icon={Scale} color="purple" title="Regrade requests" secondary={me.role === 'student' ? 'Ask for a review of a grade' : 'Review and decide on requests'} onPress={() => router.push('/regrades')} />
        {me.role === 'student' ? <Row icon={CalendarRange} color="teal" title="Weekly recap" secondary="How your week went" onPress={() => router.push('/weekly-recap')} /> : null}
      </Section>

      <Section title="Appearance">
        <Row icon={SunMoon} color="green" title="Theme" value={MODES.find((m) => m.value === pref)?.label} onPress={() => setSheet('mode')} />
        <Row icon={Palette} color="pink" title="Accent colour" value={accentThemes[accent].label} onPress={() => setSheet('accent')} />
      </Section>

      <Section title="Account">
        <Row icon={Play} title="Replay the tour" onPress={() => tour.start()} />
        {me.is_admin ? <Row icon={Shield} title="Admin console" onPress={() => router.push('/admin')} /> : null}
        <Row icon={LogOut} title="Sign out" onPress={() => void signOut()} chevron={false} />
        <Row icon={Trash2} title={deleting ? 'Deleting...' : 'Delete account'} danger disabled={deleting} onPress={() => void onDelete()} chevron={false} />
      </Section>

      <Section title="About">
        <Row icon={GraduationCap} color="blue" title="Turnin" secondary="Assignments, deadlines and grades in one place." value={`v${APP_VERSION}`} />
      </Section>

      <Sheet visible={sheet === 'mode'} onClose={() => setSheet(null)} title="Theme">
        {MODES.map((m) => (
          <SheetAction key={m.value} label={m.label} subtitle={m.subtitle} icon={m.icon} selected={pref === m.value} onPress={() => chooseMode(m.value)} />
        ))}
      </Sheet>

      <Sheet visible={sheet === 'accent'} onClose={() => setSheet(null)} title="Accent colour">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, padding: 12, justifyContent: 'center' }}>
          {ACCENT_IDS.map((id) => {
            const swatch = buildPalette(mode, id).accent;
            const on = id === accent;
            return (
              <Pressable key={id} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={accentThemes[id].label} onPress={() => chooseAccent(id)} style={{ alignItems: 'center', gap: 6, width: 84, minHeight: 44 }}>
                <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: swatch, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 3 : 0, borderColor: colors.text }}>
                  {on ? <Check size={22} color={buildPalette(mode, id).onAccent} strokeWidth={2.6} /> : null}
                </View>
                <Text size={13} weight={on ? 'semibold' : 'regular'}>
                  {accentThemes[id].label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Sheet>

      <EditProfileSheet visible={sheet === 'edit'} onClose={() => setSheet(null)} me={me} />
    </ScreenScaffold>
  );
}

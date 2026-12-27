import { Bell, CalendarRange, CircleHelp, Flame, GraduationCap, LogOut, Moon, Download, Pencil, Play, Scale, Shield, SlidersHorizontal, Sun, SunMoon, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { confirm } from '@/components/ui/dialog';
import { ScreenScaffold, Row, Section } from '@/components/ui/layout';
import { Button, HAIRLINE } from '@/components/ui/primitives';
import { DrawerSection } from '@/components/ui/drawer';
import { OptionCard, ToggleRow } from '@/components/ui/panel';
import { SelectField } from '@/components/ui/popover';
import { Text } from '@/components/ui/text';
import { EditProfileSheet } from '@/features/profile/EditProfileSheet';
import { checkForApkUpdate } from '@/lib/app-update';
import { usePushPrefs } from '@/lib/api/notifications';
import { useUpdateProfile } from '@/lib/api/profile';
import { NOTIF_CATEGORIES } from '@/lib/notifications';
import { deleteAccount, signOut } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { APP_VERSION } from '@/lib/version';
import { useProfile } from '@/providers/profile-provider';
import { useToast } from '@/providers/toast-provider';
import { useTour } from '@/providers/tour-provider';
import { useRouter } from 'expo-router';
import { useTheme, type ThemePref } from '@/theme/theme-provider';
import { ACCENT_IDS, accentThemes, buildPalette, type AccentId } from '@/theme/tokens';

const MODES: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: 'System', icon: SunMoon },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

/** Profile tab for both roles: identity, theme, accent, edit profile, tour, sign out, delete account, about. */
export function ProfileScreen() {
  const { colors, pref, setPref, accent, setAccent, name: mode } = useTheme();
  const { me } = useProfile();
  const update = useUpdateProfile();
  const toast = useToast();
  const tour = useTour();
  const router = useRouter();
  const [sheet, setSheet] = useState<'edit' | null>(null);
  const [panel, setPanel] = useState(false);
  const [checking, setChecking] = useState(false);
  const push = usePushPrefs();
  const [deleting, setDeleting] = useState(false);

  if (!me) return null;
  const roleLabel = me.role === 'student' ? 'Student' : me.role === 'admin' ? 'Admin' : 'Professor';

  const chooseMode = (p: ThemePref) => {
    setPref(p);
    update.mutate({ theme_pref: p });
  };
  const chooseAccent = (a: AccentId) => {
    setAccent(a);
    update.mutate({ accent_theme: a });
  };

  const checkUpdates = async () => {
    setChecking(true);
    const r = await checkForApkUpdate(true);
    setChecking(false);
    if (r === 'up-to-date') toast.success("You're up to date");
    else if (r === 'available') toast.success('Update available');
    else if (r === 'error') toast.error("Couldn't check");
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

  const settings = (
    <>
      <DrawerSection first title="Appearance">
        <SelectField label="Theme" value={pref} onChange={chooseMode} options={MODES} />
        <View style={{ gap: 8 }}>
          <Text size={13} weight="medium" color="text2">
            Accent colour
          </Text>
          {ACCENT_IDS.map((id) => (
            <OptionCard
              key={id}
              title={accentThemes[id].label}
              description={id === 'black' ? 'Black in light mode, white in dark (default)' : 'Brand blue for buttons and selection'}
              selected={id === accent}
              chevron={false}
              trailing={<View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: buildPalette(mode, id).accent, borderWidth: HAIRLINE, borderColor: colors.border }} />}
              onPress={() => chooseAccent(id)}
            />
          ))}
        </View>
      </DrawerSection>
      <DrawerSection title="Notifications">
        {NOTIF_CATEGORIES.map((c) => (
          <ToggleRow key={c.id} label={c.label} subtitle={c.hint} value={push.prefs[c.id]} disabled={!push.loaded} onValueChange={(v) => push.set(c.id, v)} />
        ))}
        <Text variant="caption" color="muted">
          {Platform.OS === 'web' ? 'Saved in this browser. Push notifications are sent to the mobile app.' : 'Saved on this device. Your inbox always lists everything.'}
        </Text>
      </DrawerSection>
    </>
  );

  return (
    <ScreenScaffold
      title="Profile"
      width="narrow"
      panel={{ title: 'Settings', label: 'Appearance and notifications', children: settings, open: panel, onOpenChange: setPanel }}
      menu={[
        { label: 'Replay the tour', icon: Play, onPress: () => tour.start() },
        { separator: true },
        { label: 'Sign out', icon: LogOut, onPress: () => void signOut() },
        { label: deleting ? 'Deleting...' : 'Delete account', icon: Trash2, danger: true, disabled: deleting, onPress: () => void onDelete() },
      ]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Avatar name={me.full_name} code={me.avatar_code} size={56} />
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <Text size={20} lineHeight={26} weight="regular" numberOfLines={2} accessibilityRole="header">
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
          <Row icon={Flame} title={`${me.streak_current}-day on-time streak`} secondary={`Best: ${me.streak_best} days. Submit before the deadline to keep it going.`} />
        </Section>
      ) : null}

      <Section title="Settings">
        <Row icon={SlidersHorizontal} title="Appearance and notifications" secondary={`Theme: ${MODES.find((m) => m.value === pref)?.label}  ·  Accent: ${accentThemes[accent].label}`} onPress={() => setPanel(true)} />
        <Row icon={Bell} title="Notification inbox" secondary="Reminders, grades and replies" onPress={() => router.push('/notifications')} />
        <Row icon={CircleHelp} title="Doubts" secondary={me.role === 'student' ? 'Ask your professor, see your questions' : 'Your inbox of student questions'} onPress={() => router.push('/doubts')} />
        <Row icon={Scale} title="Regrade requests" secondary={me.role === 'student' ? 'Ask for a review of a grade' : 'Review and decide on requests'} onPress={() => router.push('/regrades')} />
        {me.role === 'student' ? <Row icon={CalendarRange} title="Weekly recap" secondary="How your week went" onPress={() => router.push('/weekly-recap')} /> : null}
        {me.is_admin ? <Row icon={Shield} title="Admin console" onPress={() => router.push('/admin')} /> : null}
      </Section>

      <Section title="About">
        <Row icon={GraduationCap} title="Turnin" secondary="Assignments, deadlines and grades in one place." value={`v${APP_VERSION}`} />
        {Platform.OS === 'android' ? <Row icon={Download} title={checking ? 'Checking...' : 'Check for updates'} disabled={checking} onPress={() => void checkUpdates()} /> : null}
      </Section>

      <EditProfileSheet visible={sheet === 'edit'} onClose={() => setSheet(null)} me={me} />
    </ScreenScaffold>
  );
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter, type Href } from 'expo-router';
import { Bell, LogOut, Moon, PanelLeftClose, Play, Settings, Shield, Sun, User, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/brand/logo';
import { navActive, navSections, type NavRole } from '@/components/shell/nav';
import { Avatar } from '@/components/ui/avatar';
import { CourseDot } from '@/components/ui/course';
import { useHover } from '@/components/ui/motion';
import { Menu, useMenu } from '@/components/ui/popover';
import { HAIRLINE, IconButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useCourses } from '@/lib/api/courses';
import { useUnreadCount } from '@/lib/api/badge';
import { signOut } from '@/lib/auth';
import { useProfile } from '@/providers/profile-provider';
import { useTour, useTourTarget } from '@/providers/tour-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius, SIZE } from '@/theme/tokens';

/** One compact nav row: 18 px thin icon (or an 8 px course dot) + 14 px label; active = soft grey pill. */
export function NavRow({ id, label, Icon, dot, active, onPress }: { id?: string; label: string; Icon?: LucideIcon; /** Course id / colour: renders a colour dot instead of an icon. */ dot?: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const { hovered, handlers } = useHover();
  const ref = useTourTarget(id ?? `nav-x-${label}`);
  return (
    <Pressable
      ref={ref}
      collapsable={false}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      {...handlers}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: SIZE.navRow, paddingHorizontal: 12, borderRadius: radius.field, backgroundColor: active ? colors.surface2 : hovered ? colors.accentSoft : 'transparent' }}>
      <View style={{ width: 18, alignItems: 'center' }}>{Icon ? <Icon size={SIZE.iconNav} color={active ? colors.text : colors.text2} strokeWidth={1.5} /> : <CourseDot color={dot} size={8} />}</View>
      <Text size={14} weight={active ? 'medium' : 'regular'} style={{ flex: 1, color: active ? colors.text : colors.text2 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Small-caps muted section label (EXPLORE / BUILD / MANAGE style). */
export function NavLabel({ children }: { children: string }) {
  return (
    <Text size={11} weight="medium" color="muted" style={{ paddingHorizontal: 12, paddingTop: 20, paddingBottom: 6, textTransform: 'uppercase', letterSpacing: 0.8 }} accessibilityRole="header">
      {children}
    </Text>
  );
}

const TIP_KEY = 'turnin.tip.panels-v1';

/** Dismissible tip card (remembers the dismissal). */
function TipCard() {
  const { colors } = useTheme();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(TIP_KEY)
      .then((v) => setShown(!v))
      .catch(() => {});
  }, []);
  if (!shown) return null;
  return (
    <View style={{ marginHorizontal: 12, marginBottom: 8, padding: 12, paddingRight: 8, borderRadius: radius.card, borderWidth: HAIRLINE, borderColor: colors.border, backgroundColor: colors.surface, flexDirection: 'row', gap: 4 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text size={13} weight="medium">
          Where things live
        </Text>
        <Text size={12} color="muted">
          Extra actions are under the three-dot menu; filters and settings open in the side panel.
        </Text>
      </View>
      <IconButton
        icon={X}
        label="Dismiss tip"
        box={28}
        size={14}
        onPress={() => {
          setShown(false);
          AsyncStorage.setItem(TIP_KEY, '1').catch(() => {});
        }}
      />
    </View>
  );
}

/** Bottom icon row: notifications (badge), settings (profile), theme quick toggle. */
function IconRow({ role, go }: { role: NavRole; go: (h: Href) => void }) {
  const { name, setPref } = useTheme();
  const unread = useUnreadCount().data ?? 0;
  const bellRef = useTourTarget('bell');
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 12, paddingBottom: 4 }}>
      <View ref={bellRef} collapsable={false}>
        <IconButton icon={Bell} size={SIZE.iconNav} label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'} badge={unread > 0 ? unread : false} onPress={() => go('/notifications')} />
      </View>
      <IconButton icon={Settings} size={SIZE.iconNav} label="Settings" onPress={() => go(role === 'student' ? '/student/profile' : '/prof/profile')} />
      <IconButton icon={name === 'dark' ? Sun : Moon} size={SIZE.iconNav} label={name === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onPress={() => setPref(name === 'dark' ? 'light' : 'dark')} />
    </View>
  );
}

function AccountRow({ role, go }: { role: NavRole; go: (h: Href) => void }) {
  const { colors } = useTheme();
  const { me } = useProfile();
  const tour = useTour();
  const { anchor, setAnchor, open, close, toggle } = useMenu();
  const { hovered, handlers } = useHover();
  return (
    <>
      <View ref={setAnchor} collapsable={false}>
        <Pressable accessibilityRole="button" accessibilityLabel="Account menu" onPress={toggle} {...handlers} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, padding: 8, borderRadius: radius.field, backgroundColor: hovered || open ? colors.surface2 : 'transparent' }}>
          <Avatar name={me?.full_name} code={me?.avatar_code} size={28} />
          <Text size={13} color="text2" style={{ flex: 1 }} numberOfLines={1}>
            {me?.email ?? me?.full_name ?? 'Account'}
          </Text>
        </Pressable>
      </View>
      <Menu
        visible={open}
        onClose={close}
        anchor={anchor}
        prefer="above"
        width={232}
        items={[
          { label: 'Profile', icon: User, onPress: () => go(role === 'student' ? '/student/profile' : '/prof/profile') },
          ...(me?.is_admin ? [{ label: 'Admin console', icon: Shield, onPress: () => go('/admin') }] : []),
          { label: 'Replay tour', icon: Play, onPress: () => tour.start() },
          { separator: true as const },
          { label: 'Sign out', icon: LogOut, danger: true, onPress: () => void signOut() },
        ]}
      />
    </>
  );
}

/**
 * The navigation, shared by the persistent wide sidebar and the narrow left drawer so both have the same content and
 * compact sizing: logo row, small-caps sections, courses with colour dots, tip card, icon row and the account.
 */
export function NavContent({ role, onNavigate, onCollapse, topInset = true }: { role: NavRole; /** Called after any navigation (the drawer closes itself). */ onNavigate?: () => void; /** Drawer: shows the collapse icon in the header. */ onCollapse?: () => void; topInset?: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const path = usePathname();
  const courses = useCourses();
  const go = (h: Href) => {
    onNavigate?.();
    router.navigate(h);
  };
  const header: ReactNode = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingLeft: 20, paddingRight: 8, paddingTop: topInset ? insets.top : 0 }}>
      <Logo size={32} color={colors.accent} markColor={colors.onAccent} />
      <Text size={16} weight="medium" style={{ flex: 1 }} accessibilityRole="header">
        Turnin
      </Text>
      {onCollapse ? <IconButton icon={PanelLeftClose} size={SIZE.iconNav} label="Close menu" onPress={onCollapse} /> : null}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12, gap: 2 }} showsVerticalScrollIndicator={false}>
        {navSections(role).map((sec) => (
          <View key={sec.label} style={{ gap: 2 }}>
            <NavLabel>{sec.label}</NavLabel>
            {sec.items.map((it) => (
              <NavRow key={it.key} id={`nav-${it.key}`} label={it.label} Icon={it.icon} active={navActive(role, it, path)} onPress={() => go(it.href)} />
            ))}
          </View>
        ))}
        {courses.data && courses.data.length > 0 ? (
          <View style={{ gap: 2 }}>
            <NavLabel>Courses</NavLabel>
            {courses.data.slice(0, 12).map((c) => (
              <NavRow key={c.id} label={`${c.code} · ${c.title}`} dot={c.color ?? c.id} active={path === `/course/${c.id}`} onPress={() => go({ pathname: '/course/[id]', params: { id: c.id } })} />
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View style={{ gap: 4, paddingBottom: 12 + insets.bottom, paddingTop: 8 }}>
        <TipCard />
        <IconRow role={role} go={go} />
        <AccountRow role={role} go={go} />
      </View>
    </View>
  );
}

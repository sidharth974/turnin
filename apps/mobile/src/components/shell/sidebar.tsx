import { usePathname, useRouter } from 'expo-router';
import { LogOut, Play, Shield, User } from 'lucide-react-native';
import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NAV, type NavRole } from '@/components/shell/nav';
import { NotificationBell } from '@/components/shell/notification-bell';
import { Avatar } from '@/components/ui/avatar';
import { isHovered, useHover } from '@/components/ui/motion';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useCourses } from '@/lib/api/courses';
import { signOut } from '@/lib/auth';
import { useProfile } from '@/providers/profile-provider';
import { useTour, useTourTarget } from '@/providers/tour-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius, withAlpha } from '@/theme/tokens';
import type { Href } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';

export const SIDEBAR_WIDTH = 256;

function NavLink({ id, label, Icon, active, onPress }: { id?: string; label: string; Icon?: LucideIcon; active: boolean; onPress: () => void }) {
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
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 12, borderRadius: radius.field, backgroundColor: active ? colors.accentSoft : hovered ? colors.surface2 : 'transparent' }}>
      {Icon ? <Icon size={19} color={active ? colors.accentInk : colors.muted} strokeWidth={active ? 2.2 : 1.8} /> : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: active ? colors.accentInk : withAlpha(colors.muted, 0.5), marginHorizontal: 5.5 }} />}
      <Text size={14.5} weight={active ? 'semibold' : 'medium'} color={active ? 'text' : 'text2'} numberOfLines={1} style={{ flex: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Left navigation for wide screens: brand, role destinations, course shortcuts, bell and profile menu. */
export function Sidebar({ role }: { role: NavRole }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const path = usePathname();
  const { me } = useProfile();
  const courses = useCourses();
  const tour = useTour();
  const [menu, setMenu] = useState(false);
  const base = role === 'student' ? '/student' : '/prof';

  return (
    <View style={{ width: SIDEBAR_WIDTH, backgroundColor: colors.surface, borderRightWidth: StyleSheet.hairlineWidth * 2, borderRightColor: colors.border, paddingTop: insets.top + 16, paddingBottom: 12 + insets.bottom }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingBottom: 16 }}>
        <Image source={require('../../../assets/images/icon.png')} style={{ width: 30, height: 30, borderRadius: 8 }} accessibilityLabel="Turnin" />
        <Text variant="section" serif style={{ flex: 1 }}>
          Turnin
        </Text>
        <NotificationBell />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 10, gap: 2 }}>
        {NAV[role].map((it) => (
          <NavLink key={it.key} id={`nav-${it.key}`} label={it.label} Icon={it.icon} active={path === `${base}/${it.key}` || path.startsWith(`${base}/${it.key}/`)} onPress={() => router.navigate(it.href)} />
        ))}
        {courses.data && courses.data.length > 0 ? (
          <View style={{ marginTop: 18, gap: 2 }}>
            <Text size={11} weight="semibold" color="muted" style={{ letterSpacing: 0.9, textTransform: 'uppercase', paddingHorizontal: 12, paddingBottom: 4 }}>
              Your courses
            </Text>
            {courses.data.slice(0, 12).map((c) => (
              <NavLink key={c.id} label={`${c.code} · ${c.title}`} active={path === `/course/${c.id}`} onPress={() => router.navigate({ pathname: '/course/[id]', params: { id: c.id } })} />
            ))}
          </View>
        ) : null}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Account menu"
        onPress={() => setMenu(true)}
        style={(st) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 10, padding: 10, borderRadius: radius.field, backgroundColor: isHovered(st) ? colors.surface2 : 'transparent' })}>
        <Avatar name={me?.full_name} code={me?.avatar_code} size={36} />
        <View style={{ flex: 1 }}>
          <Text size={14} weight="semibold" numberOfLines={1}>
            {me?.full_name ?? 'Account'}
          </Text>
          <Text variant="caption" color="muted" numberOfLines={1}>
            {me?.role === 'student' ? 'Student' : me?.role === 'admin' ? 'Admin' : 'Professor'}
          </Text>
        </View>
      </Pressable>
      <Sheet visible={menu} onClose={() => setMenu(false)} title={me?.full_name ?? 'Account'}>
        <SheetAction label="Profile" icon={User} onPress={() => { setMenu(false); router.navigate(`${base}/profile` as Href); }} />
        {me?.is_admin ? <SheetAction label="Admin" icon={Shield} onPress={() => { setMenu(false); router.navigate('/admin'); }} /> : null}
        <SheetAction label="Replay tour" icon={Play} onPress={() => { setMenu(false); tour.start(); }} />
        <SheetAction label="Sign out" icon={LogOut} danger onPress={() => { setMenu(false); void signOut(); }} />
      </Sheet>
    </View>
  );
}

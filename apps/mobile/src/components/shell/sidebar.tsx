import { usePathname, useRouter } from 'expo-router';
import { LogOut, Play, Shield, User } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/brand/logo';
import { CourseDot } from '@/components/ui/course';
import { NAV, type NavRole } from '@/components/shell/nav';
import { NotificationBell } from '@/components/shell/notification-bell';
import { Avatar } from '@/components/ui/avatar';
import { isHovered, useHover } from '@/components/ui/motion';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { HAIRLINE } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useCourses } from '@/lib/api/courses';
import { signOut } from '@/lib/auth';
import { useProfile } from '@/providers/profile-provider';
import { useTour, useTourTarget } from '@/providers/tour-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';
import type { Href } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';

export const SIDEBAR_WIDTH = 240;

function NavLink({ id, label, Icon, dot, active, onPress }: { id?: string; label: string; Icon?: LucideIcon; /** Course id / colour: renders a colour dot instead of an icon. */ dot?: string; active: boolean; onPress: () => void }) {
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
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: active ? colors.surface2 : hovered ? colors.accentSoft : 'transparent' }}>
      {Icon ? <Icon size={16} color={active ? colors.text : colors.muted} strokeWidth={1.5} /> : <CourseDot color={dot} size={8} style={{ marginHorizontal: 4 }} />}
      <Text size={14} weight="medium" style={{ flex: 1, color: active ? colors.text : colors.text2 }} numberOfLines={1}>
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
    <View style={{ width: SIDEBAR_WIDTH, backgroundColor: colors.bg, borderRightWidth: HAIRLINE, borderRightColor: colors.divider, paddingTop: insets.top + 20, paddingBottom: 16 + insets.bottom }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 22, paddingRight: 12, paddingBottom: 20 }}>
        <Logo size={24} color={colors.accent} markColor={colors.onAccent} />
        <Text size={16} weight="medium" style={{ flex: 1 }}>
          Turnin
        </Text>
        <NotificationBell />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, gap: 2 }}>
        {NAV[role].map((it) => (
          <NavLink key={it.key} id={`nav-${it.key}`} label={it.label} Icon={it.icon} active={path === `${base}/${it.key}` || path.startsWith(`${base}/${it.key}/`)} onPress={() => router.navigate(it.href)} />
        ))}
        {courses.data && courses.data.length > 0 ? (
          <View style={{ marginTop: 24, gap: 2 }}>
            <Text size={12} weight="medium" color="muted" style={{ paddingHorizontal: 12, paddingBottom: 6 }}>
              Courses
            </Text>
            {courses.data.slice(0, 12).map((c) => (
              <NavLink key={c.id} label={`${c.code} · ${c.title}`} dot={c.color ?? c.id} active={path === `/course/${c.id}`} onPress={() => router.navigate({ pathname: '/course/[id]', params: { id: c.id } })} />
            ))}
          </View>
        ) : null}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Account menu"
        onPress={() => setMenu(true)}
        style={(st) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, padding: 8, borderRadius: radius.pill, backgroundColor: isHovered(st) ? colors.accentSoft : 'transparent' })}>
        <Avatar name={me?.full_name} code={me?.avatar_code} size={28} />
        <View style={{ flex: 1 }}>
          <Text size={13} weight="medium" numberOfLines={1}>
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

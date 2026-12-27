import type { Href } from 'expo-router';
import { BookOpen, CalendarDays, CircleHelp, ClipboardCheck, House, MessagesSquare, User, type LucideIcon } from 'lucide-react-native';

export type NavRole = 'student' | 'prof';
export type NavItem = { key: string; label: string; icon: LucideIcon; href: Href };

/** Tab / sidebar destinations per shell. `key` equals the route file name inside `(app)/student|prof/`. */
export const NAV: Record<NavRole, NavItem[]> = {
  student: [
    { key: 'home', label: 'Home', icon: House, href: '/student/home' },
    { key: 'courses', label: 'Courses', icon: BookOpen, href: '/student/courses' },
    { key: 'agenda', label: 'Agenda', icon: CalendarDays, href: '/student/agenda' },
    { key: 'community', label: 'Community', icon: MessagesSquare, href: '/student/community' },
    { key: 'profile', label: 'Profile', icon: User, href: '/student/profile' },
  ],
  prof: [
    { key: 'home', label: 'Home', icon: House, href: '/prof/home' },
    { key: 'courses', label: 'Courses', icon: BookOpen, href: '/prof/courses' },
    { key: 'reviews', label: 'Reviews', icon: ClipboardCheck, href: '/prof/reviews' },
    { key: 'community', label: 'Community', icon: MessagesSquare, href: '/prof/community' },
    { key: 'profile', label: 'Profile', icon: User, href: '/prof/profile' },
  ],
};

export const shellRoleFor = (role: string | null | undefined): NavRole => (role === 'student' ? 'student' : 'prof');
export const homeHref = (role: string | null | undefined): Href => (role === 'student' ? '/student/home' : '/prof/home');

export type NavSection = { label: string; items: NavItem[] };

/**
 * Drawer / sidebar structure: small-caps section labels over compact rows. `key` is the route file name inside
 * `(app)/<role>/`; items with `key` starting `/` are plain routes outside the role folder (match by path).
 */
export function navSections(role: NavRole): NavSection[] {
  const tabs = Object.fromEntries(NAV[role].map((i) => [i.key, i])) as Record<string, NavItem>;
  const doubts: NavItem = { key: '/doubts', label: 'Doubts', icon: CircleHelp, href: '/doubts' };
  return role === 'student'
    ? [
        { label: 'Learn', items: [tabs.home, tabs.courses, tabs.agenda] },
        { label: 'Community', items: [tabs.community, doubts] },
        { label: 'Account', items: [tabs.profile] },
      ]
    : [
        { label: 'Teach', items: [tabs.home, tabs.courses, tabs.reviews] },
        { label: 'Community', items: [tabs.community, doubts] },
        { label: 'Account', items: [tabs.profile] },
      ];
}

/** Is `path` inside nav item `it` of `role`? */
export function navActive(role: NavRole, it: NavItem, path: string): boolean {
  const base = role === 'student' ? '/student' : '/prof';
  const target = it.key.startsWith('/') ? it.key : `${base}/${it.key}`;
  return path === target || path.startsWith(`${target}/`);
}

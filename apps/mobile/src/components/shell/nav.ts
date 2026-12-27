import type { Href } from 'expo-router';
import { BookOpen, CalendarDays, ClipboardCheck, House, MessagesSquare, User, type LucideIcon } from 'lucide-react-native';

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

import type { MeRow } from '../../../apps/mobile/src/types/db';
import { NS, uid } from './util';

export const INSTITUTION_ID = uid(NS.institution, 1);
export const INSTITUTION_NAME = 'Sahyadri Institute of Technology';

export type Person = { id: string; name: string; roll: string; avatar: string | null; email: string };

const student = (n: number, name: string, roll: string, avatar: string | null): Person => ({
  id: uid(NS.user, 100 + n), name, roll, avatar, email: `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@sahyadri.edu`,
});

/** Index 0 is the signed-in student. Indices 1+ are classmates. */
export const STUDENTS: Person[] = [
  student(0, 'Aarav Mehta', '21CS047', 'db:av:sunny'),
  student(1, 'Diya Sharma', '21CS012', 'db:no:mochi'),
  student(2, 'Rohan Iyer', '21CS063', 'db:mi:pixel'),
  student(3, 'Ananya Gupta', '21CS005', 'db:bs:orbit'),
  student(4, 'Kabir Singh', '21CS031', null),
  student(5, 'Meera Nair', '21CS052', 'db:op:luna'),
  student(6, 'Vihaan Patel', '21CS089', 'db:bo:koda'),
  student(7, 'Ishita Bose', '21CS027', null),
  student(8, 'Arjun Reddy', '21CS003', 'db:th:zephyr'),
  student(9, 'Saanvi Desai', '21CS071', 'db:sh:maple'),
  student(10, 'Rahul Verma', '21CS084', null),
  student(11, 'Priya Menon', '21CS058', 'db:lo:nova'),
  student(12, 'Neha Kapoor', '21CS040', 'db:ad:river'),
  student(13, 'Karan Malhotra', '21CS036', null),
];
export const AARAV = STUDENTS[0]!;

export const PROF: Person = { id: uid(NS.user, 1), name: 'Dr. Meera Rao', roll: '', avatar: 'db:lo:profrao', email: 'meera.rao@sahyadri.edu' };
export const PROF_2: Person = { id: uid(NS.user, 2), name: 'Prof. Anil Kulkarni', roll: '', avatar: null, email: 'anil.kulkarni@sahyadri.edu' };
export const PROF_3: Person = { id: uid(NS.user, 3), name: 'Dr. Sunita Joshi', roll: '', avatar: 'db:ad:sunita', email: 'sunita.joshi@sahyadri.edu' };
export const PROF_4: Person = { id: uid(NS.user, 4), name: 'Prof. R. Venkatesh', roll: '', avatar: null, email: 'r.venkatesh@sahyadri.edu' };
export const ADMIN: Person = { id: uid(NS.user, 9), name: 'Kavita Deshmukh', roll: '', avatar: 'db:bs:kavita', email: 'admin@sahyadri.edu' };

export type Role = 'student' | 'prof' | 'admin';

export function meFor(role: Role, theme: 'light' | 'dark', accent = 'indigo'): MeRow {
  const base = { institution_id: INSTITUTION_ID, institution_name: INSTITUTION_NAME, accent_theme: accent, theme_pref: theme, status: 'active' as const };
  if (role === 'student') {
    return { ...base, id: AARAV.id, email: AARAV.email, full_name: AARAV.name, role: 'student', roll_no: AARAV.roll, avatar_code: AARAV.avatar, streak_current: 6, streak_best: 14, is_admin: false };
  }
  if (role === 'prof') {
    return { ...base, id: PROF.id, email: PROF.email, full_name: PROF.name, role: 'professor', roll_no: null, avatar_code: PROF.avatar, streak_current: 0, streak_best: 0, is_admin: false };
  }
  return { ...base, id: ADMIN.id, email: ADMIN.email, full_name: ADMIN.name, role: 'admin', roll_no: null, avatar_code: ADMIN.avatar, streak_current: 0, streak_best: 0, is_admin: true };
}

// Route lists per role. `IDS` comes from fixtures/index.ts (stable ids), so dynamic routes always point at real fixtures.
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

export const ROLES = ['student', 'student-idle', 'prof', 'prof-zero', 'prof-new', 'admin', 'anon', 'new', 'pending', 'broken'];

export function routesFor(role, IDS) {
  const c = IDS.course, a = IDS.assignment, s = IDS.submission, d = IDS.doubt, g = IDS.group;
  const shared = ['/notifications', '/weekly-recap', '/regrades', '/group/new', `/group/${g(1)}`, `/group/${g(2)}`, `/group/${g(5)}`, `/group/${g(1)}/moderation`, '/does-not-exist'];
  if (role === 'student') {
    return [
      '/', '/student/home', '/student/courses', '/student/agenda', '/student/community', '/student/profile',
      ...shared, `/group/${g(4)}`,
      '/doubts', `/doubts?course=${c(1)}`, `/doubts?course=${c(1)}&assignment=${a(1)}`, `/doubt/new?course=${c(1)}&assignment=${a(1)}`,
      `/doubt/${d(1)}`, `/doubt/${d(2)}`, `/doubt/${d(3)}`, `/doubt/${d(6)}`,
      ...[1, 2, 3, 4].map((n) => `/course/${c(n)}`),
      // one assignment per kind x status
      `/assignment/${a(1)}`, // code, draft
      `/assignment/${a(2)}`, // code, graded (closed)
      `/assignment/${a(3)}`, // quiz, submitted (results held)
      `/assignment/${a(4)}`, // written, missing / overdue
      `/assignment/${a(5)}`, // file, submitted
      `/assignment/${a(6)}`, // written, graded with rubric
      `/assignment/${a(7)}`, // file, late
      `/assignment/${a(8)}`, // written, returned
      `/assignment/${a(9)}`, // quiz, missing
      `/assignment/${a(10)}`, // written, draft
      `/assignment/${a(11)}`, // file, excused
      `/assignment/${a(12)}`, // quiz, missing (due tomorrow)
      `/assignment/${a(13)}`, // file, missing
      `/assignment/${a(14)}`, // code, graded
      ...[2, 3, 5, 6, 7, 8, 14].map((n) => `/submission/${s(n)}`),
      `/regrade/${s(6)}`, `/regrade/${s(14)}`, `/case/${IDS.caseAarav}`,
    ];
  }
  if (role === 'prof' || role === 'admin') {
    const prof = [
      '/', '/prof/home', '/prof/courses', '/prof/reviews', '/prof/community', '/prof/profile',
      ...shared,
      '/doubts', `/doubts?course=${c(1)}`, ...[1, 2, 5, 6].map((n) => `/doubt/${d(n)}`),
      ...[1, 2, 3, 4].map((n) => `/course/${c(n)}`),
      `/assignment/new?course=${c(1)}`,
      ...[1, 2, 3, 4, 5, 6, 9, 14, 15, 16, 17].map((n) => `/assignment/${a(n)}`),
      // review screens: low / medium / high integrity risk, quiz, file, written
      `/submission/${s(1, 1)}`, `/submission/${s(1, 3)}`, `/submission/${s(1, 5)}`, `/submission/${s(2, 5)}`, `/submission/${s(3, 2)}`, `/submission/${s(4, 5)}`, `/submission/${s(5, 2)}`, `/submission/${s(6, 3)}`, `/submission/${s(14, 8)}`,
      `/similarity/${a(1)}`, `/similarity/${a(2)}`, `/similarity/${a(4)}`, `/similarity/${a(1)}?match=${IDS.match(1)}`,
      `/replay/${s(1, 1)}`, `/replay/${s(1, 4)}`, `/replay/${s(4, 5)}`,
      `/case/${IDS.caseDiya}`, `/case/${IDS.caseAarav}`,
      `/regrade/${s(6, 0)}`, `/regrade/${s(6, 3)}`, `/regrade/${s(14, 9)}`,
    ];
    return role === 'admin' ? ['/admin', ...prof] : prof;
  }
  // Home-screen states: a professor with courses but nothing waiting, a brand-new professor, a student with nothing due.
  if (role === 'student-idle') return ['/student/home'];
  if (role === 'prof-zero' || role === 'prof-new') return ['/prof/home'];
  if (role === 'anon') return ['/login', '/auth-callback'];
  if (role === 'new') return ['/onboarding'];
  if (role === 'pending') return ['/pending'];
  if (role === 'broken') return ['/profile-error'];
  throw new Error(`unknown role ${role}`);
}

/** Expo Router files -> URL patterns, e.g. `(app)/course/[id].tsx` -> `/course/:id`. */
export function discoverAppRoutes(appDir) {
  const out = [];
  const walk = (dir, rel) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) { walk(full, [...rel, name]); continue; }
      if (!/\.tsx?$/.test(name)) continue;
      const base = name.replace(/\.tsx?$/, '');
      if (base === '_layout' || base.startsWith('+')) continue;
      const segs = [...rel, base].filter((x) => !/^\(.*\)$/.test(x)).filter((x, i, arr) => !(x === 'index' && i === arr.length - 1));
      out.push('/' + segs.map((x) => x.replace(/^\[(.+)\]$/, ':$1')).join('/'));
    }
  };
  walk(appDir, []);
  return [...new Set(out)].sort();
}

/** App route patterns that no listed route exercises (new screens added to src/app but missing here). */
export function uncoveredRoutes(patterns, allRoutes) {
  const paths = allRoutes.map((r) => r.split('?')[0]);
  return patterns.filter((p) => {
    const re = new RegExp('^' + p.replace(/:[a-zA-Z]+/g, '[^/]+') + '$');
    return !paths.some((x) => re.test(x === '' ? '/' : x));
  });
}

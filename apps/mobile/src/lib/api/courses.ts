import { useQuery } from '@tanstack/react-query';

import { readOne, readRows, view } from '@/lib/api/core';
import { keys } from '@/lib/query';
import type { CoursesRow as CourseRow } from '@/types/db';

/** All courses the user belongs to (students and professors), non-archived first. Used by the shell's course shortcuts. */
export function useCourses(opts: { includeArchived?: boolean } = {}) {
  return useQuery({
    queryKey: [...keys.courses, { archived: !!opts.includeArchived }] as const,
    queryFn: async () => {
      let q = view('v_courses').order('archived', { ascending: true }).order('code', { ascending: true });
      if (!opts.includeArchived) q = q.eq('archived', false);
      return readRows<CourseRow>(q);
    },
  });
}

export function useCourse(id: string | undefined) {
  return useQuery({
    queryKey: keys.course(id ?? 'none'),
    enabled: !!id,
    queryFn: () => readOne<CourseRow>(view('v_courses').eq('id', id!).limit(1)),
  });
}

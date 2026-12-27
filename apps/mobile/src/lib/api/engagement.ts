import { useQuery } from '@tanstack/react-query';

import { readOne, readRows, view } from '@/lib/api/core';
import { keys } from '@/lib/query';
import type { CourseProgressRow as CourseProgressRowDb, MyStatsRow } from '@/types/db';

export type EngagementStats = MyStatsRow;
export type CourseProgressRow = CourseProgressRowDb;

/** Stats for the engagement widgets. Uses `keys.myStats`' prefix so submit/doubt mutations refresh it. */
export function useEngagementStats(enabled = true) {
  return useQuery({
    queryKey: [...keys.myStats, 'engagement'] as const,
    enabled,
    queryFn: () => readOne<EngagementStats>(view('v_my_stats').limit(1)),
  });
}

export function useEngagementProgress(enabled = true) {
  return useQuery({
    queryKey: [...keys.myStats, 'progress'] as const,
    enabled,
    queryFn: () => readRows<CourseProgressRow>(view('v_course_progress')),
  });
}

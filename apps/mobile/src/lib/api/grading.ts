import { useQuery } from '@tanstack/react-query';

import { readRows, view } from '@/lib/api/core';
import type { GradeCell } from '@/lib/gradebook';

export { useExcuseStudent, useGradeSubmission, usePublishGrades, useReturnSubmission } from '@/lib/api/submissions';

export type ClassHealthRow = { course_id: string; student_id: string; student_name: string; submitted: number; missing: number; late: number; avg_score_pct: number | null; last_active_at: string | null; at_risk: boolean };
export type CourseProgressRow = { course_id: string; graded_count: number; submitted_count: number; total_assignments: number; avg_score_pct: number | null; progress: number };

export const gradingKeys = {
  book: (courseId: string) => ['grade-book', courseId] as const,
  health: (courseId: string) => ['class-health', courseId] as const,
  progress: ['course-progress'] as const,
};

/** Professor: every (student, assignment) cell of a course. */
export function useGradeBook(courseId: string | undefined) {
  return useQuery({
    queryKey: gradingKeys.book(courseId ?? 'none'),
    enabled: !!courseId,
    queryFn: () => readRows<GradeCell>(view('v_grade_book').eq('course_id', courseId!)),
  });
}

/** Professor: per-student health, at-risk first. */
export function useClassHealth(courseId: string | undefined) {
  return useQuery({
    queryKey: gradingKeys.health(courseId ?? 'none'),
    enabled: !!courseId,
    queryFn: async () => {
      const rows = await readRows<ClassHealthRow>(view('v_class_health').eq('course_id', courseId!));
      return rows.sort((a, b) => Number(b.at_risk) - Number(a.at_risk) || b.missing - a.missing || a.student_name.localeCompare(b.student_name));
    },
  });
}

/** Student: progress per course (rings on home). */
export function useCourseProgress() {
  return useQuery({ queryKey: gradingKeys.progress, queryFn: () => readRows<CourseProgressRow>(view('v_course_progress')) });
}

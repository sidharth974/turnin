import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { readOne, readRows, rpc, view } from '@/lib/api/core';
import type { AttachmentRef } from '@/lib/api/files';
import { keys, useRealtimeInvalidate } from '@/lib/query';

export type PostKind = 'announcement' | 'note' | 'schedule';

export type PostRow = {
  id: string;
  course_id: string;
  kind: PostKind;
  title: string;
  body: string | null;
  starts_at: string | null;
  ends_at: string | null;
  location: string | null;
  link: string | null;
  pinned: boolean;
  author_id: string;
  author_name: string;
  created_at: string;
  attachments: AttachmentRef[] | null;
};

/** `v_courses` row including fields the foundation's `CourseRow` stub may lack. */
export type CourseFull = {
  id: string;
  code: string;
  title: string;
  term: string | null;
  description: string | null;
  color: string | null;
  owner_id: string;
  owner_name: string;
  my_role: 'student' | 'ta' | 'professor' | null;
  join_code: string | null;
  student_count: number;
  open_assignments: number;
  regrade_window_days: number;
  archived: boolean;
  enrollment_mode: 'roster' | 'code';
};

export type MemberRow = { course_id: string; user_id: string; full_name: string; roll_no: string | null; avatar_code: string | null; role: 'student' | 'ta' | 'professor'; joined_at: string };

export const postKeys = { list: (courseId: string) => ['posts', courseId] as const, members: (courseId: string) => ['members', courseId] as const };

export function useCourseList(opts: { includeArchived?: boolean } = {}) {
  useRealtimeInvalidate('course_members', [keys.courses]);
  return useQuery({
    queryKey: [...keys.courses, 'full', { archived: !!opts.includeArchived }] as const,
    queryFn: async () => {
      let q = view('v_courses').order('archived', { ascending: true }).order('code', { ascending: true });
      if (!opts.includeArchived) q = q.eq('archived', false);
      return readRows<CourseFull>(q);
    },
  });
}

export function useCourseFull(id: string | undefined) {
  return useQuery({
    queryKey: [...keys.course(id ?? 'none'), 'full'] as const,
    enabled: !!id,
    queryFn: () => readOne<CourseFull>(view('v_courses').eq('id', id!).limit(1)),
  });
}

/** Stream of a course: pinned first, newest first. */
export function usePosts(courseId: string | undefined) {
  useRealtimeInvalidate('course_posts', [postKeys.list(courseId ?? 'none')], { filter: `course_id=eq.${courseId}`, enabled: !!courseId });
  return useQuery({
    queryKey: postKeys.list(courseId ?? 'none'),
    enabled: !!courseId,
    queryFn: async () => {
      const rows = await readRows<PostRow>(view('v_posts').eq('course_id', courseId!).order('created_at', { ascending: false }));
      return rows.sort((a, b) => Number(b.pinned) - Number(a.pinned));
    },
  });
}

export function useMembers(courseId: string | undefined) {
  return useQuery({
    queryKey: postKeys.members(courseId ?? 'none'),
    enabled: !!courseId,
    queryFn: async () => {
      const rows = await readRows<MemberRow>(view('v_course_members').eq('course_id', courseId!));
      const rank = { professor: 0, ta: 1, student: 2 } as const;
      return rows.sort((a, b) => rank[a.role] - rank[b.role] || a.full_name.localeCompare(b.full_name));
    },
  });
}

export type PostInput = { course_id: string; kind: PostKind; title: string; body: string; starts_at?: string | null; ends_at?: string | null; location?: string | null; link?: string | null; attachmentIds?: string[]; pinned?: boolean };

export function useCreatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: PostInput) =>
      rpc<string>('create_post', {
        p_course: i.course_id,
        p_kind: i.kind,
        p_title: i.title.trim(),
        p_body: i.body,
        p_starts_at: i.starts_at ?? null,
        p_ends_at: i.ends_at ?? null,
        p_location: i.location ?? null,
        p_link: i.link ?? null,
        p_attachment_ids: i.attachmentIds ?? null,
        p_pinned: !!i.pinned,
      }),
    onSuccess: (_id, i) => {
      void qc.invalidateQueries({ queryKey: postKeys.list(i.course_id) });
      void qc.invalidateQueries({ queryKey: keys.agenda });
    },
  });
}

export function useUpdatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { course_id: string; post_id: string; patch: Record<string, unknown> }) => rpc('update_post', { p_post: i.post_id, p_patch: i.patch }),
    onSuccess: (_r, i) => {
      void qc.invalidateQueries({ queryKey: postKeys.list(i.course_id) });
      void qc.invalidateQueries({ queryKey: keys.agenda });
    },
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: { course_id: string; post_id: string }) => rpc('delete_post', { p_post: i.post_id }),
    onSuccess: (_r, i) => {
      void qc.invalidateQueries({ queryKey: postKeys.list(i.course_id) });
      void qc.invalidateQueries({ queryKey: keys.agenda });
    },
  });
}

// ---- course management ------------------------------------------------------------------------------------------

export type CourseFormInput = { code: string; title: string; term: string; description: string; color: string; enrollment_mode: 'roster' | 'code'; regrade_window_days: number };

export function useSaveCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (i: { id?: string; form: CourseFormInput }): Promise<string> => {
      const f = i.form;
      const patch = { code: f.code.trim(), title: f.title.trim(), term: f.term.trim() || null, description: f.description.trim(), color: f.color, enrollment_mode: f.enrollment_mode, regrade_window_days: f.regrade_window_days };
      if (i.id) {
        await rpc('update_course', { p_course: i.id, p_patch: patch });
        return i.id;
      }
      const id = await rpc<string>('create_course', { p_code: patch.code, p_title: patch.title, p_term: patch.term, p_description: patch.description, p_color: patch.color });
      if (f.enrollment_mode !== 'roster' || f.regrade_window_days !== 7) await rpc('update_course', { p_course: id, p_patch: { enrollment_mode: f.enrollment_mode, regrade_window_days: f.regrade_window_days } });
      return id;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.courses }),
  });
}

export function useArchiveCourse() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: { id: string; archived: boolean }) => rpc('archive_course', { p_course: i.id, p_archived: i.archived }), onSuccess: () => void qc.invalidateQueries({ queryKey: keys.courses }) });
}

export function useRotateJoinCode() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => rpc<string>('rotate_join_code', { p_course: id }), onSuccess: () => void qc.invalidateQueries({ queryKey: keys.courses }) });
}

/** Student: join by code (roster-mode courses only accept rostered students; the server decides). */
export function useJoinCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => rpc<string>('join_course', { p_join_code: code.trim() }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.courses });
      void qc.invalidateQueries({ queryKey: keys.agenda });
    },
  });
}

export function useLeaveCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => rpc('leave_course', { p_course: id }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.courses });
      void qc.invalidateQueries({ queryKey: keys.agenda });
    },
  });
}

export function useRemoveMember() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: { course_id: string; user_id: string }) => rpc('remove_member', { p_course: i.course_id, p_user: i.user_id }), onSuccess: (_r, i) => void qc.invalidateQueries({ queryKey: postKeys.members(i.course_id) }) });
}

export function useSetMemberRole() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: { course_id: string; user_id: string; role: 'student' | 'ta' }) => rpc('set_member_role', { p_course: i.course_id, p_user: i.user_id, p_role: i.role }), onSuccess: (_r, i) => void qc.invalidateQueries({ queryKey: postKeys.members(i.course_id) }) });
}

/** Patch a few course fields (enrollment mode, regrade window...). */
export function useCoursePatch() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: { id: string; patch: Record<string, unknown> }) => rpc('update_course', { p_course: i.id, p_patch: i.patch }), onSuccess: () => void qc.invalidateQueries({ queryKey: keys.courses }) });
}

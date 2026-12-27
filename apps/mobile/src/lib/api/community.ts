import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { readOne, readRows, rpc, view } from '@/lib/api/core';
import type { MemberAction, ModLogEntry, ReportAction } from '@/lib/modlog';
import type { GroupCommentsRow, GroupMembersRow, GroupPostsRow, GroupsRow, ReportsRow } from '@/types/db';
import { useRealtimeInvalidate } from '@/lib/query';

export type GroupRow = GroupsRow;
export type GroupMemberRow = GroupMembersRow;
export type GroupPostRow = GroupPostsRow;
export type GroupCommentRow = GroupCommentsRow;
export type ReportRow = ReportsRow;
export type ModLogRow = ModLogEntry;

export const communityKeys = {
  all: ['community'] as const,
  groups: ['community', 'groups'] as const,
  group: (id: string) => ['community', 'group', id] as const,
  members: (id: string) => ['community', 'members', id] as const,
  posts: (id: string) => ['community', 'posts', id] as const,
  comments: (postId: string) => ['community', 'comments', postId] as const,
  reports: (id: string) => ['community', 'reports', id] as const,
  modlog: (id: string) => ['community', 'modlog', id] as const,
};

export function useGroups() {
  useRealtimeInvalidate('groups', [communityKeys.groups]);
  useRealtimeInvalidate('group_members', [communityKeys.groups]);
  return useQuery({
    queryKey: communityKeys.groups,
    queryFn: () => readRows<GroupRow>(view('v_groups').order('member_count', { ascending: false }).limit(300)),
  });
}

export function useGroup(id: string | undefined) {
  return useQuery({
    queryKey: communityKeys.group(id ?? 'none'),
    enabled: !!id,
    queryFn: () => readOne<GroupRow>(view('v_groups').eq('id', id!).limit(1)),
  });
}

export function useGroupMembers(id: string | undefined) {
  useRealtimeInvalidate('group_members', [communityKeys.members(id ?? 'none'), communityKeys.group(id ?? 'none')], { filter: id ? `group_id=eq.${id}` : undefined, enabled: !!id });
  return useQuery({
    queryKey: communityKeys.members(id ?? 'none'),
    enabled: !!id,
    queryFn: () => readRows<GroupMemberRow>(view('v_group_members').eq('group_id', id!).order('joined_at', { ascending: true })),
  });
}

export function useGroupPosts(id: string | undefined) {
  useRealtimeInvalidate('group_posts', [communityKeys.posts(id ?? 'none')], { filter: id ? `group_id=eq.${id}` : undefined, enabled: !!id });
  return useQuery({
    queryKey: communityKeys.posts(id ?? 'none'),
    enabled: !!id,
    queryFn: () => readRows<GroupPostRow>(view('v_group_posts').eq('group_id', id!).order('created_at', { ascending: false }).limit(200)),
  });
}

export function usePostComments(postId: string | undefined, enabled = true) {
  useRealtimeInvalidate('group_comments', [communityKeys.comments(postId ?? 'none')], { filter: postId ? `post_id=eq.${postId}` : undefined, enabled: !!postId && enabled });
  return useQuery({
    queryKey: communityKeys.comments(postId ?? 'none'),
    enabled: !!postId && enabled,
    queryFn: () => readRows<GroupCommentRow>(view('v_group_comments').eq('post_id', postId!).order('created_at', { ascending: true })),
  });
}

/** Moderator-only queue. Non-moderators get an empty list from the view. */
export function useReports(id: string | undefined, enabled: boolean) {
  useRealtimeInvalidate('reports', [communityKeys.reports(id ?? 'none')], { filter: id ? `group_id=eq.${id}` : undefined, enabled: !!id && enabled });
  return useQuery({
    queryKey: communityKeys.reports(id ?? 'none'),
    enabled: !!id && enabled,
    queryFn: () => readRows<ReportRow>(view('v_reports').eq('group_id', id!).order('created_at', { ascending: false }).limit(200)),
  });
}

/** The public moderation log: visible to every member. */
export function useModLog(id: string | undefined) {
  useRealtimeInvalidate('mod_log', [communityKeys.modlog(id ?? 'none')], { filter: id ? `group_id=eq.${id}` : undefined, enabled: !!id });
  return useQuery({
    queryKey: communityKeys.modlog(id ?? 'none'),
    enabled: !!id,
    queryFn: () => readRows<ModLogRow>(view('v_mod_log').eq('group_id', id!).order('created_at', { ascending: false }).limit(300)),
  });
}

function useInvalidateCommunity() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: communityKeys.all });
}

export function useCreateGroup() {
  const done = useInvalidateCommunity();
  return useMutation({
    mutationFn: (g: { name: string; topic: string; description: string; rules: string; visibility: string }) =>
      rpc<string>('create_group', { p_name: g.name.trim(), p_topic: g.topic.trim(), p_description: g.description.trim(), p_rules: g.rules.trim(), p_visibility: g.visibility }),
    onSuccess: done,
  });
}

export function useJoinGroup() {
  const done = useInvalidateCommunity();
  return useMutation({ mutationFn: (groupId: string) => rpc<void>('join_group', { p_group: groupId }), onSuccess: done });
}

export function useLeaveGroup() {
  const done = useInvalidateCommunity();
  return useMutation({ mutationFn: (groupId: string) => rpc<void>('leave_group', { p_group: groupId }), onSuccess: done });
}

export function useCreateGroupPost(groupId: string) {
  const done = useInvalidateCommunity();
  return useMutation({
    mutationFn: (p: { title: string; body: string; attachmentIds: string[] }) => rpc<string>('create_group_post', { p_group: groupId, p_title: p.title.trim(), p_body: p.body.trim(), p_attachment_ids: p.attachmentIds }),
    onSuccess: done,
  });
}

export function useCommentOnPost() {
  const done = useInvalidateCommunity();
  return useMutation({ mutationFn: (v: { postId: string; body: string }) => rpc<string>('comment_group_post', { p_post: v.postId, p_body: v.body.trim() }), onSuccess: done });
}

export function useLikePost(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { postId: string; on: boolean }) => rpc<void>('like_group_post', { p_post: v.postId, p_on: v.on }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: communityKeys.posts(groupId) });
      const prev = qc.getQueryData<GroupPostRow[]>(communityKeys.posts(groupId));
      if (prev) qc.setQueryData<GroupPostRow[]>(communityKeys.posts(groupId), prev.map((p) => (p.id === v.postId ? { ...p, i_liked: v.on, like_count: Math.max(0, p.like_count + (v.on ? 1 : -1)) } : p)));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(communityKeys.posts(groupId), ctx.prev);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: communityKeys.posts(groupId) }),
  });
}

export function useReportContent() {
  return useMutation({ mutationFn: (v: { kind: 'post' | 'comment'; ref: string; reason: string }) => rpc<string>('report_content', { p_kind: v.kind, p_ref: v.ref, p_reason: v.reason.trim() }) });
}

export function useModerate() {
  const done = useInvalidateCommunity();
  return useMutation({ mutationFn: (v: { reportId: string; action: ReportAction; reason: string }) => rpc<void>('moderate', { p_report: v.reportId, p_action: v.action, p_reason: v.reason.trim() }), onSuccess: done });
}

export function useModerateMember() {
  const done = useInvalidateCommunity();
  return useMutation({
    mutationFn: (v: { groupId: string; userId: string; action: MemberAction; reason: string }) => rpc<void>('moderate_member', { p_group: v.groupId, p_user: v.userId, p_action: v.action, p_reason: v.reason.trim() }),
    onSuccess: done,
  });
}

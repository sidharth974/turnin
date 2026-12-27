import type { Href } from 'expo-router';

/** `ref` jsonb carried by `v_notifications` rows and push payloads: `{type, id, course_id?}`. */
export type NotificationRef = { type?: string; id?: string; course_id?: string; group_id?: string } | null | undefined;

/** Where tapping a notification (or a push) should go. Null when there is nothing to open. */
export function routeForRef(ref: NotificationRef): Href | null {
  if (!ref?.type) return null;
  const id = ref.id ?? ref.course_id;
  switch (ref.type) {
    case 'assignment':
    case 'quiz':
      return id ? { pathname: '/assignment/[id]', params: { id } } : null;
    case 'submission':
      return id ? { pathname: '/submission/[id]', params: { id } } : null;
    case 'regrade':
      // The ref id is the regrade REQUEST id; `/regrades` lists it (the in-app inbox resolves it to the submission, see NotificationsScreen).
      return { pathname: '/regrades' };
    case 'recap':
    case 'weekly_recap':
      return { pathname: '/weekly-recap' };
    case 'group_post': {
      const gid = (ref as { group_id?: string }).group_id ?? id;
      return gid ? { pathname: '/group/[id]', params: { id: gid } } : null;
    }
    case 'case':
      return id ? { pathname: '/case/[id]', params: { id } } : null;
    case 'doubt':
      return id ? { pathname: '/doubt/[id]', params: { id } } : null;
    case 'course':
    case 'post':
    case 'roster':
      return ref.course_id || id ? { pathname: '/course/[id]', params: { id: (ref.course_id ?? id) as string } } : null;
    case 'group':
      return id ? { pathname: '/group/[id]', params: { id } } : null;
    default:
      return null;
  }
}

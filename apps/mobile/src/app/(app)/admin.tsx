import { Redirect } from 'expo-router';

import { homeHref } from '@/components/shell/nav';
import { AdminScreen } from '@/features/admin/AdminScreen';
import { useProfile } from '@/providers/profile-provider';

/** Admin console (owner email only; the server enforces it too). */
export default function AdminRoute() {
  const { me } = useProfile();
  if (!me?.is_admin) return <Redirect href={homeHref(me?.role)} />;
  return <AdminScreen />;
}

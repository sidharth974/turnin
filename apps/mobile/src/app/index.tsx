import { Redirect } from 'expo-router';

import { homeHref } from '@/components/shell/nav';
import { useAuth } from '@/providers/auth-provider';
import { useProfile } from '@/providers/profile-provider';

/** Entry: sends each user to the right place for their state (the root layout guards enforce the same rules). */
export default function Index() {
  const { session } = useAuth();
  const { me, error } = useProfile();
  if (!session) return <Redirect href="/login" />;
  if (!me) return <Redirect href={error ? '/profile-error' : '/onboarding'} />;
  if (me.role !== 'admin' && me.status !== 'active') return <Redirect href="/pending" />;
  return <Redirect href={homeHref(me.role)} />;
}

import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { homeHref } from '@/components/shell/nav';
import { useProfile } from '@/providers/profile-provider';

/** prof shell: the AppShell provides navigation (sidebar on wide screens, left drawer on narrow ones); the tab bar renders nothing. */
export default function ProfessorLayout() {
  const { me } = useProfile();
  if (!me) return null;
  if (me.role !== 'professor' && me.role !== 'admin') return <Redirect href={homeHref(me.role)} />;
  return (
    <Tabs tabBar={() => null} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="courses" />
      <Tabs.Screen name="reviews" />
      <Tabs.Screen name="community" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

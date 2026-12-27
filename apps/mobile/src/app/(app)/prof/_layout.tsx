import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { homeHref } from '@/components/shell/nav';
import { makeTabBar } from '@/components/shell/tab-bar';
import { useProfile } from '@/providers/profile-provider';

const TabBar = makeTabBar('prof');

/** prof shell: bottom tabs on narrow screens; on wide screens the AppShell sidebar replaces them (the tab bar renders nothing). */
export default function ProfessorLayout() {
  const { me } = useProfile();
  if (!me) return null;
  if (me.role !== 'professor' && me.role !== 'admin') return <Redirect href={homeHref(me.role)} />;
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="courses" />
      <Tabs.Screen name="reviews" />
      <Tabs.Screen name="community" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

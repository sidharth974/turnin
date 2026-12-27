import { useRouter } from 'expo-router';
import { CalendarDays } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { FadeRise } from '@/components/ui/motion';
import { DrawerSection } from '@/components/ui/drawer';
import { SelectField } from '@/components/ui/popover';
import { Row, ScreenScaffold, Section } from '@/components/ui/layout';
import { groupByDay } from '@/lib/agenda';
import { useAgenda } from '@/lib/api/agenda';
import { useCourseList } from '@/lib/api/posts';
import { dayLabel, timeLabel } from '@/lib/format';

/** Everything dated: deadlines and scheduled sessions, grouped by day, marked with a course dot. */
export function StudentAgendaScreen() {
  const router = useRouter();
  const q = useAgenda();
  const courses = useCourseList({ includeArchived: true });
  const [when, setWhen] = useState<'upcoming' | 'earlier'>('upcoming');
  const colorOf = useMemo(() => new Map((courses.data ?? []).map((c) => [c.id, c.color ?? c.id])), [courses.data]);
  return (
    <ScreenScaffold title="Agenda" width="reading" panel={{ title: 'Filters', badge: when !== 'upcoming', children: <DrawerSection first><SelectField label="Show" value={when} onChange={setWhen} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'earlier', label: 'Earlier' }]} /></DrawerSection> }} gap={40} onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      <QueryBoundary
        q={q}
        skeleton={<SkeletonRows />}
        isEmpty={() => false}>
        {(all) => {
          const startToday = new Date();
          startToday.setHours(0, 0, 0, 0);
          const items = all.filter((x) => (when === 'upcoming' ? new Date(x.ends_at ?? x.at) >= startToday : new Date(x.at) < startToday));
          let groups = groupByDay(items, (x) => x.at);
          if (when === 'earlier') groups = groups.reverse().slice(0, 30);
          if (groups.length === 0) return <EmptyState icon={CalendarDays} title={when === 'upcoming' ? 'Nothing coming up' : 'Nothing earlier'} message={when === 'upcoming' ? 'Deadlines and class sessions from your courses show up here.' : 'Past deadlines and sessions will be listed here.'} />;
          return (
            <View style={{ gap: 48 }}>
              {groups.map((g, gi) => (
                <FadeRise key={g.key} index={gi}>
                <Section title={`${dayLabel(g.date)} · ${g.date.toLocaleDateString(undefined, { weekday: 'long' })}`}>
                  {g.items.map((it) => (
                    <Row
                      key={`${it.kind}-${it.ref_id}`}
                      color={colorOf.get(it.course_id) ?? it.course_id}
                      title={it.title}
                      secondary={`${it.course_code} · ${it.kind === 'assignment_due' ? 'Due' : 'Class'} ${timeLabel(new Date(it.at))}${it.ends_at ? ` to ${timeLabel(new Date(it.ends_at))}` : ''}`}
                      onPress={() => (it.kind === 'assignment_due' ? router.push({ pathname: '/assignment/[id]', params: { id: it.ref_id } }) : router.push({ pathname: '/course/[id]', params: { id: it.course_id } }))}
                    />
                  ))}
                </Section>
                </FadeRise>
              ))}
            </View>
          );
        }}
      </QueryBoundary>
    </ScreenScaffold>
  );
}

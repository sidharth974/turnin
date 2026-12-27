import { useRouter } from 'expo-router';
import { CalendarDays, CalendarClock, ClipboardList } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { Segmented } from '@/components/ui/forms';
import { Row, ScreenScaffold, Section } from '@/components/ui/layout';
import { Text } from '@/components/ui/text';
import { courseColor, groupByDay } from '@/lib/agenda';
import { useAgenda } from '@/lib/api/agenda';
import { useCourseList } from '@/lib/api/posts';
import { dayLabel, timeLabel } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';

/** Everything dated: deadlines and scheduled sessions, grouped by day, tinted per course. */
export function StudentAgendaScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const q = useAgenda();
  const courses = useCourseList({ includeArchived: true });
  const [when, setWhen] = useState<'upcoming' | 'earlier'>('upcoming');
  const colorOf = useMemo(() => new Map((courses.data ?? []).map((c) => [c.id, c.color])), [courses.data]);
  return (
    <ScreenScaffold title="Agenda" tabRoot onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      <Segmented accessibilityLabel="Period" options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'earlier', label: 'Earlier' }]} value={when} onChange={setWhen} />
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
            <View style={{ gap: 18 }}>
              {groups.map((g) => (
                <Section key={g.key} title={`${dayLabel(g.date)} · ${g.date.toLocaleDateString(undefined, { weekday: 'long' })}`}>
                  {g.items.map((it) => (
                    <Row
                      key={`${it.kind}-${it.ref_id}`}
                      leading={
                        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
                          {it.kind === 'assignment_due' ? <ClipboardList size={19} color={colors.text2} strokeWidth={1.8} /> : <CalendarClock size={19} color={colors.text2} strokeWidth={1.8} />}
                          <View style={{ position: 'absolute', top: 1, right: 1, width: 10, height: 10, borderRadius: 5, backgroundColor: courseColor(colorOf.get(it.course_id), it.course_code) }} />
                        </View>
                      }
                      title={it.title}
                      secondary={`${it.course_code} · ${it.kind === 'assignment_due' ? 'Due' : 'Class'} ${timeLabel(new Date(it.at))}${it.ends_at ? ` to ${timeLabel(new Date(it.ends_at))}` : ''}`}
                      onPress={() => (it.kind === 'assignment_due' ? router.push({ pathname: '/assignment/[id]', params: { id: it.ref_id } }) : router.push({ pathname: '/course/[id]', params: { id: it.course_id } }))}
                    />
                  ))}
                </Section>
              ))}
              <Text variant="caption" color="muted" align="center">
                Colour dots show the course.
              </Text>
            </View>
          );
        }}
      </QueryBoundary>
    </ScreenScaffold>
  );
}

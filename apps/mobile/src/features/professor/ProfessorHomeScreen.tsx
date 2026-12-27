import { useRouter, type Href } from 'expo-router';
import { Check, CircleHelp, ClipboardCheck, FilePlus2, FolderPlus, Megaphone, Plus, Scale, ShieldAlert, Users } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { CourseDot } from '@/components/ui/course';
import { ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { ScreenScaffold, SectionHeader, useBreakpoint } from '@/components/ui/layout';
import type { MenuEntry } from '@/components/ui/popover';
import { Button } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { AllClear } from '@/features/home/AllClear';
import { MenuAnchor } from '@/features/home/MenuAnchor';
import { HomeHeader } from '@/features/home/HomeHeader';
import { HomeBlock, HomeLayout } from '@/features/home/HomeLayout';
import { ActivityRow, AttentionRow, CourseRow, HomeList, HomeRow } from '@/features/home/HomeRow';
import { QuickActions, type QuickAction } from '@/features/home/QuickActions';
import { WeekStrip } from '@/features/home/WeekStrip';
import { CourseFormSheet } from '@/features/professor/CourseFormSheet';
import { firstName } from '@/features/professor/greeting';
import { useAllAssignments } from '@/lib/api/assignments';
import { useNotifications } from '@/lib/api/notifications';
import { useCourseList } from '@/lib/api/posts';
import { useNeedsReview, useOpenCases, useProfessorQueues } from '@/lib/api/stats';
import { dateTimeLabel, plural } from '@/lib/format';
import { ageShort, countByDay, dayKeyOf, profSummary, submissionRate, weekDays } from '@/lib/home';
import { routeForRef } from '@/lib/links';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';

type CourseKind = 'assignment' | 'post' | 'roster';

/** Numbered first-run guide. Each step is done or not from real data. */
function FirstRun({ steps }: { steps: { label: string; hint: string; done: boolean; onPress: () => void }[] }) {
  const { colors } = useTheme();
  const current = steps.findIndex((s) => !s.done);
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader title={steps.every((s) => !s.done) ? 'Set up your first course' : 'Finish setting up'} />
      <HomeList>
        {steps.map((s, i) => (
          <HomeRow
            key={s.label}
            muted={s.done}
            title={s.label}
            secondary={s.hint}
            lead={
              s.done ? (
                <Check size={16} color={colors.muted} strokeWidth={1.5} />
              ) : (
                <Text size={13} weight="medium" color={i === current ? 'text' : 'muted'}>
                  {i + 1}
                </Text>
              )
            }
            onPress={s.done ? undefined : s.onPress}
          />
        ))}
      </HomeList>
    </View>
  );
}

/** Professor home: summary, quick actions, what needs attention, this week's deadlines, courses and recent activity. */
export function ProfessorHomeScreen() {
  const router = useRouter();
  const { me } = useProfile();
  const { isWide } = useBreakpoint();
  const review = useNeedsReview();
  const all = useAllAssignments();
  const queues = useProfessorQueues();
  const cases = useOpenCases();
  const courses = useCourseList();
  const notifs = useNotifications();
  const [form, setForm] = useState(false);
  const [pick, setPick] = useState<CourseKind | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const courseList = useMemo(() => courses.data ?? [], [courses.data]);
  const assignments = useMemo(() => all.data ?? [], [all.data]);
  const first = firstName(me?.full_name);
  const greeting = first ? `Hello, ${first}` : 'Welcome';
  const reg = queues.data?.regrades ?? [];
  const dbt = queues.data?.doubts ?? [];
  const toReview = (cases.data ?? []).filter((c) => c.status === 'responded');
  const awaiting = (cases.data ?? []).filter((c) => c.status === 'open').length;
  const counts = { toGrade: review.totalWaiting, doubts: dbt.length, regrades: reg.length, flags: toReview.length };
  const attentionLoading = review.isLoading || queues.isLoading || cases.isLoading;
  const allZero = !attentionLoading && counts.toGrade + counts.doubts + counts.regrades + counts.flags === 0;
  const summary = attentionLoading ? undefined : profSummary(counts);
  const noCourses = !courses.isLoading && courseList.length === 0;

  const week = useMemo(() => weekDays(now), [now]);
  const live = useMemo(() => assignments.filter((a) => a.status === 'published' && a.due_at && week.some((d) => d.key === dayKeyOf(a.due_at!))).sort((a, b) => new Date(a.due_at!).getTime() - new Date(b.due_at!).getTime()), [assignments, week]);
  const dayCounts = useMemo(() => countByDay(live, (a) => a.due_at), [live]);
  const shown = day ? live.filter((a) => dayKeyOf(a.due_at!) === day) : live;
  const colorOf = useMemo(() => new Map(courseList.map((c) => [c.id, c.color ?? c.id])), [courseList]);

  const courseRows = useMemo(
    () =>
      courseList.map((c) => {
        const mine = assignments.filter((a) => a.course_id === c.id && a.status !== 'draft');
        const grade = review.rows.filter((r) => r.a.course_id === c.id).reduce((s, r) => s + r.waiting, 0);
        return { c, grade, rate: submissionRate(mine.filter((a) => a.status === 'published' || a.status === 'closed')) };
      }),
    [courseList, assignments, review.rows],
  );

  const steps = [
    { label: 'Create a course', hint: 'A code, a title and a colour.', done: courseList.length > 0, onPress: () => setForm(true) },
    { label: 'Add your students', hint: 'Roster by roll number plus email or phone.', done: courseList.some((c) => c.student_count > 0), onPress: () => courseList[0] && router.push(`/course/${courseList[0].id}?tab=roster` as Href) },
    { label: 'Post an assignment', hint: 'Written, file, code or quiz.', done: assignments.some((a) => a.status !== 'draft'), onPress: () => courseList[0] && router.push(`/assignment/new?course=${courseList[0].id}` as Href) },
  ];
  const showFirstRun = !courses.isLoading && !all.isLoading && !steps.every((s) => s.done);

  const go = (kind: CourseKind, id: string) => {
    if (kind === 'assignment') router.push(`/assignment/new?course=${id}` as Href);
    else if (kind === 'post') router.push(`/course/${id}?tab=stream` as Href);
    else router.push(`/course/${id}?tab=roster` as Href);
  };
  const withCourse = (kind: CourseKind, show: () => void) => () => {
    if (courseList.length === 1) go(kind, courseList[0].id);
    else {
      setPick(kind);
      show();
    }
  };
  const pickItems: MenuEntry[] = courseList.map((c) => ({ label: `${c.code} · ${c.title}`, onPress: () => pick && go(pick, c.id) }));
  const actionsFor = (show: () => void): QuickAction[] =>
    noCourses
      ? [{ label: 'Course', icon: Plus, onPress: () => setForm(true) }]
      : [
          { label: 'Assignment', icon: FilePlus2, onPress: withCourse('assignment', show) },
          { label: 'Post', icon: Megaphone, onPress: withCourse('post', show) },
          { label: 'Import roster', icon: Users, onPress: withCourse('roster', show) },
          { label: 'Course', icon: FolderPlus, onPress: () => setForm(true) },
        ];

  const refresh = () => {
    void review.refetch();
    void queues.refetch();
    void cases.refetch();
    void courses.refetch();
    void notifs.refetch();
  };
  const sheet = <CourseFormSheet visible={form} onClose={() => setForm(false)} onSaved={(id) => router.push({ pathname: '/course/[id]', params: { id } })} />;

  const attention = (
    <View style={{ gap: 12 }}>
      <SectionHeader title="Needs attention" />
      {attentionLoading ? (
        <SkeletonRows count={3} />
      ) : allZero ? (
        <AllClear hint="New submissions, doubts and regrade requests will show up here." />
      ) : (
        <HomeList>
          <AttentionRow icon={ClipboardCheck} label="Submissions to grade" count={counts.toGrade} secondary={review.rows[0] ? `Most in ${review.rows[0].a.course_code}: ${review.rows[0].a.title}` : undefined} onPress={() => router.push('/prof/reviews')} />
          <AttentionRow icon={CircleHelp} label="Doubts waiting" count={counts.doubts} secondary={dbt[0] ? `Oldest waiting ${ageShort(dbt[0].created_at, now)}` : undefined} onPress={() => router.push('/doubts')} />
          <AttentionRow icon={Scale} label="Regrade requests" count={counts.regrades} secondary={reg[0] ? `Oldest waiting ${ageShort(reg[0].created_at, now)}` : undefined} onPress={() => router.push('/regrades')} />
          <AttentionRow icon={ShieldAlert} label="Integrity cases to review" count={counts.flags} secondary={awaiting > 0 ? `${awaiting} more awaiting a student reply` : 'Students have responded'} onPress={() => toReview[0] && router.push(`/case/${toReview[0].id}` as Href)} />
        </HomeList>
      )}
    </View>
  );

  const thisWeek = (
    <View style={{ gap: 12 }}>
      <SectionHeader title="This week" count={live.length || undefined} />
      {all.isLoading ? (
        <SkeletonRows count={2} />
      ) : all.isError ? (
        <ErrorState error={all.error} onRetry={() => void all.refetch()} />
      ) : (
        <>
          <WeekStrip days={week} counts={dayCounts} selected={day} onSelect={setDay} />
          {shown.length === 0 ? (
            <Text variant="meta" color="muted">
              {live.length === 0 ? 'No deadlines this week.' : 'Nothing due on this day.'}
            </Text>
          ) : (
            <HomeList>
              {shown.map((a) => (
                <HomeRow
                  key={a.id}
                  lead={<CourseDot color={colorOf.get(a.course_id)} size={8} />}
                  title={a.title}
                  secondary={`${a.course_code} · ${dateTimeLabel(a.due_at)}`}
                  value={a.student_count ? `${a.submitted_count ?? 0}/${a.student_count}` : undefined}
                  progress={a.student_count ? (a.submitted_count ?? 0) / a.student_count : null}
                  onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: a.id } })}
                />
              ))}
            </HomeList>
          )}
        </>
      )}
    </View>
  );

  const rail = (
    <>
      {courseRows.length > 0 ? (
        <HomeBlock index={4}>
          <View style={{ gap: 12 }}>
            <SectionHeader title="Your courses" action={courseRows.length > 5 ? { label: 'All courses', onPress: () => router.push('/prof/courses') } : { label: 'Manage', onPress: () => router.push('/prof/courses') }} />
            <HomeList>
              {courseRows.slice(0, 5).map(({ c, grade, rate }) => (
                <CourseRow key={c.id} color={colorOf.get(c.id)} code={c.code} title={c.title} secondary={`${plural(c.student_count, 'student')}${grade > 0 ? ` · ${grade} to grade` : ''}`} progress={rate} onPress={() => router.push({ pathname: '/course/[id]', params: { id: c.id } })} />
              ))}
            </HomeList>
          </View>
        </HomeBlock>
      ) : null}
      {(notifs.data ?? []).length > 0 ? (
        <HomeBlock index={5}>
          <View style={{ gap: 12 }}>
            <SectionHeader title="Recent activity" action={{ label: 'All', onPress: () => router.push('/notifications') }} />
            <HomeList>
              {(notifs.data ?? []).slice(0, 6).map((n) => (
                <ActivityRow key={n.id} kind={n.kind} refType={n.ref?.type} title={n.title} at={n.created_at} onPress={() => (n.ref?.type === 'regrade' ? router.push('/regrades') : (() => { const h = routeForRef(n.ref); if (h) router.push(h); })())} />
              ))}
            </HomeList>
          </View>
        </HomeBlock>
      ) : null}
    </>
  );

  const main = (
    <>
      <HomeBlock index={0}>
        <HomeHeader greeting={greeting} summary={noCourses ? 'Create a course to get started' : summary} now={now} />
      </HomeBlock>
      <HomeBlock index={1}>
        <MenuAnchor items={pickItems}>{(show) => <QuickActions actions={actionsFor(show)} bleed={isWide ? 0 : 24} />}</MenuAnchor>
      </HomeBlock>
      {showFirstRun ? (
        <HomeBlock index={2}>
          <FirstRun steps={steps} />
          {noCourses ? (
            <View style={{ paddingTop: 16 }}>
              <Button label="Create your first course" icon={Plus} onPress={() => setForm(true)} />
            </View>
          ) : null}
        </HomeBlock>
      ) : null}
      {noCourses ? null : <HomeBlock index={2}>{attention}</HomeBlock>}
      {noCourses ? null : <HomeBlock index={3}>{thisWeek}</HomeBlock>}
    </>
  );

  return (
    <ScreenScaffold title={isWide ? undefined : 'Home'} width="wide" gap={36} onRefresh={refresh} refreshing={review.isRefetching} menu={[{ label: 'Doubt inbox', icon: CircleHelp, onPress: () => router.push('/doubts') }, { label: 'Regrade requests', icon: Scale, onPress: () => router.push('/regrades') }]}>
      <HomeLayout main={main} rail={rail} />
      {sheet}
    </ScreenScaffold>
  );
}

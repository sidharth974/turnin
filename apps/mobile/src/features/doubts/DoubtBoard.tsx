import { useRouter } from 'expo-router';
import { CircleHelp, MessageSquareReply, Plus, SlidersHorizontal } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { SearchField, Segmented } from '@/components/ui/forms';
import { Row, Section } from '@/components/ui/layout';
import { Button, IconButton } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { Markdownish } from '@/components/ui/markdownish';
import { DoubtFiltersSheet } from '@/features/doubts/DoubtFiltersSheet';
import { DoubtListItem } from '@/features/doubts/DoubtParts';
import { ReplyComposer } from '@/features/doubts/ReplyComposer';
import { useCourses } from '@/lib/api/courses';
import { useAssignmentOptions, useDoubts, type DoubtRow } from '@/lib/api/doubts';
import { activeFilterCount, applyDoubtFilters, DEFAULT_DOUBT_FILTERS, groupSimilarDoubts, slaInfo, sortInbox, type DoubtFilters } from '@/lib/doubts';
import { plural } from '@/lib/format';
import { useNow } from '@/lib/use-now';

type Q = ReturnType<typeof useDoubts>;

/** `/doubt/new` with an optional course / assignment preselected. */
export function askDoubtHref(courseId?: string | null, assignmentId?: string | null) {
  const params: Record<string, string> = {};
  if (courseId) params.course = courseId;
  if (assignmentId) params.assignment = assignmentId;
  return { pathname: '/doubt/new' as const, params };
}

/**
 * The doubt list: search, filter sheet, status/assignment/mine/unanswered filters, professor inbox ordering (open first,
 * SLA ordering, overdue badges), "Most asked" grouping and quick replies. Pure view: pass the query from `useDoubts`.
 * Use `<EmbeddedDoubtBoard>` to drop a board into another screen.
 */
export function DoubtBoard({ q, courseId, assignmentId, staff }: { q: Q; courseId?: string | null; assignmentId?: string | null; staff: boolean }) {
  const router = useRouter();
  const courses = useCourses();
  const assignments = useAssignmentOptions(courseId ?? null);
  const [filters, setFilters] = useState<DoubtFilters>({ ...DEFAULT_DOUBT_FILTERS, assignmentId: assignmentId ?? null });
  const [sheet, setSheet] = useState(false);
  const [mode, setMode] = useState<'inbox' | 'grouped'>('inbox');
  const [quick, setQuick] = useState<DoubtRow | null>(null);

  const courseLabel = useMemo(() => new Map((courses.data ?? []).map((c) => [c.id, c.code])), [courses.data]);
  const assignmentTitle = useMemo(() => new Map((assignments.data ?? []).map((a) => [a.id, a.title])), [assignments.data]);

  const all = q.data;
  const filtered = useMemo(() => {
    if (!all) return [];
    const f = applyDoubtFilters(all, filters);
    return staff ? sortInbox(f) : f;
  }, [all, filters, staff]);
  const groups = useMemo(() => (staff && mode === 'grouped' ? groupSimilarDoubts(filtered) : []), [staff, mode, filtered]);
  const filterCount = activeFilterCount(filters);

  const open = (d: DoubtRow) => router.push({ pathname: '/doubt/[id]', params: { id: d.id } });
  const nowTick = useNow();
  const summary = useMemo(() => {
    if (!all || !staff) return null;
    const unanswered = all.filter((d) => d.status === 'open').length;
    const overdue = all.filter((d) => slaInfo(d, nowTick).overdue).length;
    return `${plural(unanswered, 'open doubt')}${overdue > 0 ? ` · ${overdue} overdue` : ''}`;
  }, [all, staff, nowTick]);

  const item = (d: DoubtRow) => (
    <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        <DoubtListItem doubt={d} staff={staff} courseLabel={courseId ? null : courseLabel.get(d.course_id)} assignmentTitle={d.assignment_id ? assignmentTitle.get(d.assignment_id) : null} onPress={() => open(d)} />
      </View>
      {staff ? (
        <View style={{ width: 52, alignItems: 'center' }}>
          {d.status === 'open' ? <IconButton icon={MessageSquareReply} label={`Quick reply to ${d.title}`} onPress={() => setQuick(d)} /> : null}
        </View>
      ) : null}
    </View>
  );

  let body;
  if (q.isLoading) body = <SkeletonRows count={5} />;
  else if (q.isError && !q.data) body = <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  else if ((all?.length ?? 0) === 0) {
    body = (
      <EmptyState
        icon={CircleHelp}
        title={staff ? 'No doubts yet' : 'No doubts here yet'}
        message={staff ? 'When students ask questions, they appear here with a reply deadline.' : 'Stuck on something? Ask your professor. You can keep it private or share it with the course.'}
        action={!staff ? <Button label="Ask a doubt" icon={Plus} onPress={() => router.push(askDoubtHref(courseId, assignmentId))} /> : undefined}
      />
    );
  } else if (filtered.length === 0) {
    body = <EmptyState compact icon={CircleHelp} title="Nothing matches" message="Try a different search or clear the filters." action={<Button label="Clear filters" variant="secondary" onPress={() => setFilters({ ...DEFAULT_DOUBT_FILTERS })} />} />;
  } else if (staff && mode === 'grouped') {
    body =
      groups.length === 0 ? (
        <EmptyState compact icon={CircleHelp} title="No repeated questions" message="Doubts with similar titles are grouped here once two or more students ask the same thing." />
      ) : (
        <View style={{ gap: 16 }}>
          {groups.map((g) => (
            <Section key={g.key} title={`${g.title} (${g.items.length})`}>
              {g.items.map(item)}
            </Section>
          ))}
        </View>
      );
  } else {
    body = <Section>{filtered.map(item)}</Section>;
  }

  return (
    <View style={{ gap: 14 }}>
      {!staff ? <View style={{ alignItems: 'flex-start' }}><Button label="Ask a doubt" icon={Plus} onPress={() => router.push(askDoubtHref(courseId, assignmentId))} /></View> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <SearchField style={{ flex: 1 }} value={filters.query} onChangeText={(v) => setFilters((f) => ({ ...f, query: v }))} placeholder="Search doubts" />
        <IconButton icon={SlidersHorizontal} label={filterCount > 0 ? `Filters, ${filterCount} active` : 'Filters'} badge={filterCount > 0 ? filterCount : false} onPress={() => setSheet(true)} />
      </View>
      {staff ? (
        <View style={{ gap: 8 }}>
          <Segmented value={mode} onChange={setMode} accessibilityLabel="Doubt view" options={[{ value: 'inbox', label: 'Inbox' }, { value: 'grouped', label: 'Most asked' }]} />
          {summary ? (
            <Text variant="caption" color="muted">
              {summary}
            </Text>
          ) : null}
        </View>
      ) : null}
      {body}
      <DoubtFiltersSheet visible={sheet} onClose={() => setSheet(false)} filters={filters} onChange={setFilters} assignments={assignments.data ?? []} staff={staff} />
      <Sheet visible={!!quick} onClose={() => setQuick(null)} title="Quick reply">
        {quick ? (
          <View style={{ gap: 12, padding: 10 }}>
            <View style={{ gap: 4 }}>
              <Text size={13} weight="medium" color="muted">
                {quick.author_name}
              </Text>
              <Text variant="rowTitle">{quick.title}</Text>
              <Markdownish text={quick.body.length > 400 ? `${quick.body.slice(0, 400)}...` : quick.body} />
            </View>
            <ReplyComposer doubtId={quick.id} courseId={quick.course_id} staff defaultAnswer placeholder="Write your answer" onPosted={() => setQuick(null)} />
            <Row title="Open full thread" onPress={() => { const id = quick.id; setQuick(null); router.push({ pathname: '/doubt/[id]', params: { id } }); }} />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

/** Drop-in board for another screen (e.g. an assignment or course page): `<EmbeddedDoubtBoard courseId={c} assignmentId={a} staff={isProf} />`. */
export function EmbeddedDoubtBoard({ courseId, assignmentId, staff }: { courseId: string; assignmentId?: string | null; staff: boolean }) {
  const q = useDoubts({ courseId, assignmentId: assignmentId ?? null });
  return <DoubtBoard q={q} courseId={courseId} assignmentId={assignmentId} staff={staff} />;
}

/** `/similarity/[assignmentId]` (professor): run the cohort check, review matches side by side, decide. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Gavel, ListFilter, Play, ShieldCheck, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { TextArea } from '@/components/ui/forms';
import { ScreenScaffold, Section, Row, useBreakpoint } from '@/components/ui/layout';
import { Badge, Button, Chip, IconButton, Note } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { errorMessage } from '@/lib/errors';
import { useAssignmentLite, useDecideMatch, useMatches, useMatchSubmissions, useOpenCase, useRunSimilarity, type SimilarityMatchesRow } from '@/lib/api/integrity';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius, space } from '@/theme/tokens';

import { CohortHeat } from './CohortHeat';
import { activeFilterCount, DEFAULT_FILTER, filterMatches, type MatchFilter } from './cohort';
import { matchTone, percentLabel } from './copy';
import { SideBySide } from './SideBySide';

const STATUS_LABEL = { open: 'Open', dismissed: 'Dismissed', confirmed: 'Confirmed' } as const;

export function SimilarityScreen() {
  const { assignmentId, match: matchParam } = useLocalSearchParams<{ assignmentId: string; match?: string }>();
  const router = useRouter();
  const toast = useToast();
  const { isWide } = useBreakpoint();
  const assignment = useAssignmentLite(assignmentId);
  const q = useMatches(assignmentId);
  const run = useRunSimilarity();
  const [filter, setFilter] = useState<MatchFilter>(DEFAULT_FILTER);
  const [sheet, setSheet] = useState<null | 'filter' | 'case' | 'note'>(null);
  const [selected, setSelected] = useState<string | null>(typeof matchParam === 'string' ? matchParam : null);
  const [view, setView] = useState<'matches' | 'cohort'>('matches');

  const all = useMemo(() => q.data ?? [], [q.data]);
  const list = useMemo(() => filterMatches(all, filter), [all, filter]);
  // wide layouts always show a match: the first of the list until one is picked
  const activeId = selected ?? (isWide ? (list[0]?.id ?? null) : null);
  const current: SimilarityMatchesRow | null = all.find((m) => m.id === activeId) ?? null;
  // a deep link to a match that the default filter hides must still open
  if (current && !list.some((m) => m.id === current.id) && filter.status !== 'all') setFilter({ ...filter, status: 'all', min: 0 });

  const subs = useMatchSubmissions(current?.submission_a, current?.submission_b);

  const runCheck = async () => {
    if (!assignmentId) return;
    try {
      const r = await run.mutateAsync(assignmentId);
      toast.success(`Compared ${r.submissions} submissions: ${r.matches} ${r.matches === 1 ? 'match' : 'matches'} found.`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const filterCount = activeFilterCount(filter);
  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
      <Button label={run.isPending ? 'Comparing...' : 'Run check'} icon={Play} onPress={runCheck} loading={run.isPending} variant="secondary" />
      <Segment value={view} onChange={setView} />
      <View style={{ flex: 1 }} />
      <IconButton icon={ListFilter} label={filterCount ? `Filters, ${filterCount} active` : 'Filters'} badge={filterCount || undefined} onPress={() => setSheet('filter')} />
    </View>
  );

  const listBody = q.isLoading ? (
    <SkeletonRows count={5} />
  ) : q.isError ? (
    <ErrorState error={q.error} onRetry={() => q.refetch()} />
  ) : all.length === 0 ? (
    <EmptyState icon={ShieldCheck} title="No matches yet" message="Run the check to compare every submission of this assignment. Matches above the threshold appear here." action={<Button label="Run check" icon={Play} onPress={runCheck} loading={run.isPending} />} />
  ) : view === 'cohort' ? (
    <Section title="Cohort" card>
      <View style={{ padding: space.lg }}>
        <CohortHeat matches={all} onPick={(id) => (setSelected(id), setView('matches'))} />
      </View>
    </Section>
  ) : list.length === 0 ? (
    <EmptyState compact title="Nothing matches these filters" message="Loosen the filters to see more." action={<Button label="Reset filters" variant="secondary" onPress={() => setFilter({ status: 'all', kind: 'all', min: 0 })} />} />
  ) : (
    <Section title={`${list.length} ${list.length === 1 ? 'match' : 'matches'}`} card>
      {list.map((m) => (
        <Row
          key={m.id}
          title={`${m.name_a} and ${m.name_b}`}
          secondary={`${m.kind === 'code' ? 'Code' : 'Text'} · ${STATUS_LABEL[m.status]}${m.note ? ' · note added' : ''}`}
          trailing={<Badge label={percentLabel(m.score)} tone={matchTone(m.score) === 'neutral' ? 'neutral' : matchTone(m.score)} />}
          selected={m.id === activeId}
          onPress={() => setSelected(m.id)}
          chevron
        />
      ))}
    </Section>
  );

  const viewer = current ? (
    <MatchViewer match={current} subs={subs} onClose={() => setSelected(null)} showClose={!isWide} onOpenCase={() => setSheet('case')} onDecide={() => setSheet('note')} />
  ) : isWide ? (
    <EmptyState compact icon={ShieldCheck} title="Select a match" message="Choose a pair on the left to compare them side by side." />
  ) : null;

  return (
    <ScreenScaffold title="Similarity" subtitle={assignment.data ? `${assignment.data.title} · ${assignment.data.course_code}` : undefined} back width="wide" onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      <Note>Matches are prompts to look closer, not verdicts. Review both submissions, then decide. Students are never told who they matched with.</Note>
      {header}
      {isWide ? (
        <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'flex-start' }}>
          <View style={{ width: 360, gap: space.md }}>{listBody}</View>
          <View style={{ flex: 1 }}>{viewer}</View>
        </View>
      ) : current ? (
        viewer
      ) : (
        listBody
      )}

      <Sheet visible={sheet === 'filter'} onClose={() => setSheet(null)} title="Filter matches">
        <View style={{ gap: space.lg, paddingBottom: space.md }}>
          <FilterGroup label="Status" options={[['open', 'Open'], ['confirmed', 'Confirmed'], ['dismissed', 'Dismissed'], ['all', 'All']]} value={filter.status} onChange={(v) => setFilter({ ...filter, status: v as MatchFilter['status'] })} />
          <FilterGroup label="Kind" options={[['all', 'All'], ['code', 'Code'], ['text', 'Written']]} value={filter.kind} onChange={(v) => setFilter({ ...filter, kind: v as MatchFilter['kind'] })} />
          <FilterGroup label="Minimum score" options={[['0', 'Any'], ['0.3', '30%'], ['0.5', '50%'], ['0.7', '70%'], ['0.85', '85%']]} value={String(filter.min)} onChange={(v) => setFilter({ ...filter, min: Number(v) })} />
          <Button label="Reset" variant="ghost" onPress={() => setFilter(DEFAULT_FILTER)} />
        </View>
      </Sheet>
      {current ? (
        <>
          <DecisionSheet visible={sheet === 'note'} onClose={() => setSheet(null)} match={current} />
          <CaseSheet visible={sheet === 'case'} onClose={() => setSheet(null)} match={current} onOpened={(id) => router.push({ pathname: '/case/[id]', params: { id } })} />
        </>
      ) : null}
    </ScreenScaffold>
  );
}

function Segment({ value, onChange }: { value: 'matches' | 'cohort'; onChange: (v: 'matches' | 'cohort') => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.xs }} accessibilityRole="tablist">
      <Chip label="Matches" selected={value === 'matches'} onPress={() => onChange('matches')} />
      <Chip label="Cohort" selected={value === 'cohort'} onPress={() => onChange('cohort')} />
    </View>
  );
}

function FilterGroup({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text variant="caption" weight="semibold" color="muted">{label.toUpperCase()}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {options.map(([v, l]) => (
          <Chip key={v} label={l} selected={value === v} onPress={() => onChange(v)} />
        ))}
      </View>
    </View>
  );
}

function MatchViewer({ match, subs, onClose, showClose, onOpenCase, onDecide }: { match: SimilarityMatchesRow; subs: ReturnType<typeof useMatchSubmissions>; onClose: () => void; showClose: boolean; onOpenCase: () => void; onDecide: () => void }) {
  const { colors } = useTheme();
  const decide = useDecideMatch();
  const toast = useToast();
  const quick = async (status: 'dismissed' | 'confirmed' | 'open') => {
    if (status === 'confirmed') {
      const ok = await confirm('Confirm this match?', 'It marks the shared work as confirmed and raises the integrity risk for both students. You can change it later.', { confirmLabel: 'Confirm match' });
      if (!ok) return;
    }
    try {
      await decide.mutateAsync({ match: match.id, status, note: match.note });
      toast.success(status === 'dismissed' ? 'Match dismissed' : status === 'confirmed' ? 'Match confirmed' : 'Match reopened');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
        {showClose ? <Button label="All matches" icon={ArrowLeft} variant="ghost" compact onPress={onClose} /> : null}
        <Text weight="semibold" style={{ flex: 1 }} numberOfLines={2}>{match.name_a} and {match.name_b}</Text>
        <Badge label={STATUS_LABEL[match.status]} tone={match.status === 'confirmed' ? 'danger' : match.status === 'dismissed' ? 'neutral' : 'accent'} />
      </View>
      {match.note ? (
        <View style={{ backgroundColor: colors.surface2, borderRadius: radius.thumb, padding: space.md }}>
          <Text variant="caption" color="muted">YOUR NOTE</Text>
          <Text variant="meta">{match.note}</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
        {match.status !== 'dismissed' ? <Button label="Dismiss" icon={X} variant="secondary" compact onPress={() => quick('dismissed')} loading={decide.isPending} /> : <Button label="Reopen" variant="secondary" compact onPress={() => quick('open')} loading={decide.isPending} />}
        {match.status !== 'confirmed' ? <Button label="Confirm" icon={ShieldCheck} variant="secondary" compact onPress={() => quick('confirmed')} loading={decide.isPending} /> : null}
        <Button label="Add note" variant="ghost" compact onPress={onDecide} />
        <Button label="Open a review" icon={Gavel} compact onPress={onOpenCase} />
      </View>
      {subs.isLoading ? <SkeletonRows count={3} /> : subs.isError ? <ErrorState error={subs.error} onRetry={() => subs.refetch()} /> : <SideBySide match={match} a={subs.data?.a ?? null} b={subs.data?.b ?? null} />}
    </View>
  );
}

function DecisionSheet({ visible, onClose, match }: { visible: boolean; onClose: () => void; match: SimilarityMatchesRow }) {
  const decide = useDecideMatch();
  const toast = useToast();
  const [note, setNote] = useState(match.note ?? '');
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setNote(match.note ?? '');
  }
  const save = async () => {
    try {
      await decide.mutateAsync({ match: match.id, status: match.status, note: note.trim() || null });
      toast.success('Note saved');
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Note on this match">
      <View style={{ gap: space.md, paddingBottom: space.md }}>
        <Text variant="meta" color="muted">Only you and other staff see this note. The student does not.</Text>
        <TextArea label="Note" value={note} onChangeText={setNote} minLines={4} maxLength={2000} placeholder="What did you check, and what did you conclude?" />
        <Button label="Save note" onPress={save} loading={decide.isPending} full />
      </View>
    </Sheet>
  );
}

function CaseSheet({ visible, onClose, match, onOpened }: { visible: boolean; onClose: () => void; match: SimilarityMatchesRow; onOpened: (id: string) => void }) {
  const openCase = useOpenCase();
  const toast = useToast();
  const [who, setWho] = useState<'a' | 'b'>('a');
  const [note, setNote] = useState('');
  const submit = async () => {
    try {
      const id = await openCase.mutateAsync({ match: match.id, submission: who === 'a' ? match.submission_a : match.submission_b, note: note.trim() || null });
      toast.success('Academic review opened. The student has been notified.');
      onClose();
      setNote('');
      onOpened(id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Open an academic review">
      <View style={{ gap: space.md, paddingBottom: space.md }}>
        <Text variant="meta" color="muted">A review asks one student to explain their work. You can open one for each student. The student sees your note, never the name or work of the other student.</Text>
        <SheetAction label={match.name_a} selected={who === 'a'} onPress={() => setWho('a')} />
        <SheetAction label={match.name_b} selected={who === 'b'} onPress={() => setWho('b')} />
        <TextArea label="Note to the student" value={note} onChangeText={setNote} minLines={4} maxLength={4000} placeholder="Describe what you noticed and what you would like them to explain." />
        {openCase.isError ? <Note>{errorMessage(openCase.error)}</Note> : null}
        <Button label="Open review" icon={Gavel} onPress={submit} loading={openCase.isPending} full />
      </View>
    </Sheet>
  );
}

export default SimilarityScreen;

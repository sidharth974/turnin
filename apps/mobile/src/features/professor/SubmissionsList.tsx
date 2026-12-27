import { useRouter } from 'expo-router';
import { Check, Clock, ShieldAlert, SlidersHorizontal } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { SearchField } from '@/components/ui/forms';
import { Row, Section } from '@/components/ui/layout';
import { Badge, Button, IconButton } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { StatusPill } from '@/components/ui/status-pill';
import { Text } from '@/components/ui/text';
import { useSubmissions, type SubmissionRow } from '@/lib/api/submissions';
import { dateTimeLabel, formatScore } from '@/lib/format';
import { activeFilterCount, DEFAULT_FILTERS, filterSubmissions, type ReviewFilters } from '@/lib/review';

const STATUS: { v: ReviewFilters['status']; l: string }[] = [
  { v: 'all', l: 'All submissions' },
  { v: 'to_grade', l: 'Needs grading' },
  { v: 'graded', l: 'Graded' },
  { v: 'unpublished', l: 'Graded, not published' },
  { v: 'returned', l: 'Returned for rework' },
];
const SORT: { v: ReviewFilters['sort']; l: string }[] = [
  { v: 'newest', l: 'Newest first' },
  { v: 'oldest', l: 'Oldest first' },
  { v: 'name', l: 'Name' },
  { v: 'roll', l: 'Roll number' },
  { v: 'risk', l: 'Integrity risk' },
  { v: 'similarity', l: 'Similarity' },
];

/** Submissions of one assignment with a filters sheet (status, late, flagged, sort) and search. */
export function SubmissionsList({ assignmentId, points }: { assignmentId: string; points: number }) {
  const router = useRouter();
  const q = useSubmissions(assignmentId);
  const [f, setF] = useState<ReviewFilters>(DEFAULT_FILTERS);
  const [open, setOpen] = useState(false);
  const rows = useMemo(() => filterSubmissions(q.data ?? [], f), [q.data, f]);
  const n = activeFilterCount(f);
  const set = (p: Partial<ReviewFilters>) => setF((x) => ({ ...x, ...p }));
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <SearchField style={{ flex: 1 }} value={f.search} onChangeText={(v) => set({ search: v })} placeholder="Search name or roll no" />
        <IconButton icon={SlidersHorizontal} label={n ? `Filters, ${n} active` : 'Filters'} badge={n || undefined} onPress={() => setOpen(true)} />
      </View>
      <QueryBoundary q={q} skeleton={<SkeletonRows />} isEmpty={(d) => d.length === 0} empty={<EmptyState title="No submissions yet" message="Submitted work appears here the moment students turn it in." />}>
        {() =>
          rows.length === 0 ? (
            <EmptyState compact title="No matches" message="Adjust the filters." action={<Button label="Clear filters" variant="secondary" compact onPress={() => setF(DEFAULT_FILTERS)} />} />
          ) : (
            <Section>
              {rows.map((s: SubmissionRow) => (
                <Row
                  key={s.id}
                  avatar={{ name: s.student_name }}
                  title={s.student_name}
                  secondary={`${s.roll_no ?? ''}${s.roll_no ? ' · ' : ''}${s.submitted_at ? dateTimeLabel(s.submitted_at) : ''}${s.version > 1 ? ` · v${s.version}` : ''}${s.similarity_max ? ` · ${Math.round(s.similarity_max * 100)}% similar` : ''}`}
                  trailing={
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <StatusPill status={s.status === 'graded' && !s.grade_published_at ? 'graded' : s.my_status} compact label={s.status === 'graded' && s.score != null ? `${formatScore(s.score, points)}${s.grade_published_at ? '' : ' draft'}` : undefined} />
                      {s.risk !== 'low' ? <Badge label={`${s.risk} risk`} tone={s.risk === 'high' ? 'danger' : 'warn'} icon={ShieldAlert} /> : s.is_late ? <Badge label="Late" tone="warn" icon={Clock} /> : null}
                    </View>
                  }
                  onPress={() => router.push({ pathname: '/submission/[id]', params: { id: s.id } })}
                />
              ))}
            </Section>
          )
        }
      </QueryBoundary>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Filter and sort">
        <Text size={12} weight="semibold" color="muted" style={{ paddingHorizontal: 14, paddingTop: 6 }}>
          STATUS
        </Text>
        {STATUS.map((s) => (
          <SheetAction key={s.v} label={s.l} selected={f.status === s.v} onPress={() => set({ status: s.v })} />
        ))}
        <Text size={12} weight="semibold" color="muted" style={{ paddingHorizontal: 14, paddingTop: 10 }}>
          SHOW ONLY
        </Text>
        <SheetAction label="Late submissions" icon={Clock} selected={f.lateOnly} onPress={() => set({ lateOnly: !f.lateOnly })} />
        <SheetAction label="Flagged (risk, similarity or open case)" icon={ShieldAlert} selected={f.flaggedOnly} onPress={() => set({ flaggedOnly: !f.flaggedOnly })} />
        <Text size={12} weight="semibold" color="muted" style={{ paddingHorizontal: 14, paddingTop: 10 }}>
          SORT
        </Text>
        {SORT.map((s) => (
          <SheetAction key={s.v} label={s.l} selected={f.sort === s.v} onPress={() => set({ sort: s.v })} />
        ))}
        <View style={{ padding: 10, flexDirection: 'row', gap: 8 }}>
          <Button label="Reset" variant="secondary" icon={Check} onPress={() => setF({ ...DEFAULT_FILTERS, search: f.search })} style={{ flex: 1 }} />
          <Button label="Done" onPress={() => setOpen(false)} style={{ flex: 1 }} />
        </View>
      </Sheet>
    </View>
  );
}

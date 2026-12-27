import { View } from 'react-native';

import { Button, Switch } from '@/components/ui/primitives';
import { SidePanel } from '@/components/ui/drawer';
import { Text } from '@/components/ui/text';
import type { AssignmentOption } from '@/lib/api/doubts';
import { DEFAULT_DOUBT_FILTERS, type DoubtFilters, type DoubtStatus } from '@/lib/doubts';
import { ChipRow } from '@/features/doubts/DoubtParts';

const STATUS_OPTIONS: { value: DoubtStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Any status' },
  { value: 'open', label: 'Open' },
  { value: 'answered', label: 'Answered' },
  { value: 'resolved', label: 'Resolved' },
];

function ToggleRow({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
      <View style={{ flex: 1 }}>
        <Text size={14} weight="medium">
          {label}
        </Text>
        <Text variant="caption" color="muted">
          {hint}
        </Text>
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

/** Secondary filters for the doubt list (status, assignment, mine, unanswered). Applied live; "Reset" clears them. */
export function DoubtFiltersSheet({ visible, onClose, filters, onChange, assignments, staff }: { visible: boolean; onClose: () => void; filters: DoubtFilters; onChange: (f: DoubtFilters) => void; assignments: AssignmentOption[]; staff: boolean }) {
  return (
    <SidePanel visible={visible} onClose={onClose} title="Filter doubts">
      <View style={{ gap: 16, padding: 4 }}>
        <View style={{ gap: 8 }}>
          <Text size={13} weight="medium" color="text2">
            Status
          </Text>
          <ChipRow options={STATUS_OPTIONS} value={filters.status} onChange={(v) => onChange({ ...filters, status: v as DoubtFilters['status'] })} />
        </View>
        {assignments.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text size={13} weight="medium" color="text2">
              Assignment
            </Text>
            <ChipRow options={[{ value: '', label: 'All' }, ...assignments.map((a) => ({ value: a.id, label: a.title }))]} value={filters.assignmentId ?? ''} onChange={(v) => onChange({ ...filters, assignmentId: v || null })} />
          </View>
        ) : null}
        {!staff ? <ToggleRow label="Only my doubts" hint="Hide questions from classmates" value={filters.mine} onChange={(v) => onChange({ ...filters, mine: v })} /> : null}
        <ToggleRow label="Unanswered only" hint="Open doubts with no replies yet" value={filters.unanswered} onChange={(v) => onChange({ ...filters, unanswered: v })} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Reset" variant="secondary" onPress={() => onChange({ ...DEFAULT_DOUBT_FILTERS, query: filters.query })} />
          <Button label="Done" onPress={onClose} />
        </View>
      </View>
    </SidePanel>
  );
}

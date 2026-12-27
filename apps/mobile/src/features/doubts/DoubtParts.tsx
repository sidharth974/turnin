import { Clock, Globe, Lock } from 'lucide-react-native';
import { View } from 'react-native';

import { Badge, Chip } from '@/components/ui/primitives';
import { Row } from '@/components/ui/layout';
import { Text } from '@/components/ui/text';
import type { DoubtRow } from '@/lib/api/doubts';
import { DOUBT_STATUS_LABEL, slaInfo, type DoubtStatus } from '@/lib/doubts';
import { plural, relativeTime } from '@/lib/format';
import { useNow } from '@/lib/use-now';

const STATUS_TONE: Record<DoubtStatus, 'warn' | 'accent' | 'ok'> = { open: 'warn', answered: 'accent', resolved: 'ok' };

export function DoubtStatusBadge({ status }: { status: DoubtStatus }) {
  return <Badge label={DOUBT_STATUS_LABEL[status]} tone={STATUS_TONE[status]} />;
}

/** Live SLA badge; renders nothing when there is no SLA information. Overdue reads clearly as text, not just colour. */
export function SlaBadge({ doubt }: { doubt: Pick<DoubtRow, 'status' | 'sla_due_at' | 'answered_at'> }) {
  const now = useNow();
  const s = slaInfo(doubt, now);
  if (s.state === 'none') return null;
  const tone = s.state === 'overdue' ? 'danger' : s.state === 'soon' ? 'warn' : s.state === 'met' ? 'ok' : 'neutral';
  return <Badge label={s.label} tone={tone} icon={Clock} />;
}

export function VisibilityBadge({ visibility }: { visibility: DoubtRow['visibility'] }) {
  return visibility === 'private' ? <Badge label="Private to professor" icon={Lock} /> : <Badge label="Public to course" icon={Globe} />;
}

/** One doubt as a list row. Staff see an overdue badge in place of the status; the SLA countdown is on the thread. */
export function DoubtListItem({ doubt, courseLabel, assignmentTitle, staff, onPress }: { doubt: DoubtRow; courseLabel?: string | null; assignmentTitle?: string | null; staff: boolean; onPress: () => void }) {
  const now = useNow();
  const sla = slaInfo(doubt, now);
  const parts = [
    staff ? doubt.author_name : doubt.is_mine ? 'You' : doubt.author_name,
    courseLabel,
    assignmentTitle,
    doubt.question_ref,
    plural(doubt.reply_count, 'reply', 'replies'),
    relativeTime(doubt.created_at, now),
  ].filter(Boolean);
  return (
    <Row
      title={doubt.title}
      secondary={parts.join(' · ')}
      onPress={onPress}
      trailing={staff && sla.overdue ? <Badge label="Overdue" tone="danger" icon={Clock} /> : <DoubtStatusBadge status={doubt.status} />}
      accessibilityLabel={`${doubt.title}. ${DOUBT_STATUS_LABEL[doubt.status]}${sla.overdue ? ', reply overdue' : ''}. ${parts.join(', ')}`}
    />
  );
}

/** Small horizontal run of chips. */
export function ChipRow({ options, value, onChange }: { options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => (
        <Chip key={o.value} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </View>
  );
}

export function Hint({ children }: { children: string }) {
  return (
    <Text variant="caption" color="muted">
      {children}
    </Text>
  );
}

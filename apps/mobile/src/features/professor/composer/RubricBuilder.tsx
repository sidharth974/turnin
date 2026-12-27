import { Plus, Trash2 } from 'lucide-react-native';
import { View } from 'react-native';

import { TextField } from '@/components/ui/forms';
import { Button, IconButton } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { newRubricItem } from '@/lib/composer';
import { rubricMax, type RubricItem } from '@/lib/grading';

/** Rubric rows (label + points). Total should equal the assignment points. */
export function RubricBuilder({ items, onChange, error }: { items: RubricItem[]; onChange: (v: RubricItem[]) => void; error?: string }) {
  const set = (i: number, p: Partial<RubricItem>) => onChange(items.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <View style={{ gap: 10 }}>
      {items.map((r, i) => (
        <View key={r.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <TextField style={{ flex: 1 }} label={i === 0 ? 'Criterion' : undefined} accessibilityLabel={`Criterion ${i + 1}`} value={r.label} onChangeText={(v) => set(i, { label: v })} placeholder="e.g. Correctness" maxLength={120} />
          <TextField style={{ width: 90 }} label={i === 0 ? 'Points' : undefined} accessibilityLabel={`Points for criterion ${i + 1}`} value={String(r.points)} onChangeText={(v) => set(i, { points: Number(v.replace(',', '.')) || 0 })} keyboardType="decimal-pad" />
          <IconButton icon={Trash2} label={`Remove criterion ${i + 1}`} onPress={() => onChange(items.filter((_, j) => j !== i))} />
        </View>
      ))}
      {error ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : items.length ? (
        <Text variant="caption" color="muted">
          Total {rubricMax(items)} points
        </Text>
      ) : null}
      <Button label="Add criterion" icon={Plus} variant="secondary" compact onPress={() => onChange([...items, newRubricItem()])} />
    </View>
  );
}

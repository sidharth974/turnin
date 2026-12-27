import { Plus, Trash2 } from 'lucide-react-native';
import { View } from 'react-native';

import { Field, Segmented, TextArea, TextField } from '@/components/ui/forms';
import { Button, Chip, IconButton, Switch } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import type { LanguageRow } from '@/lib/api/assignments';
import { newStarter, newTest, type AssignmentDraft, type CompareMode, type TestDraft } from '@/lib/composer';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

/** Code assignment setup: languages, limits, hidden-result policy, starter files, test cases. */
export function CodeSetup({ draft, set, languages, errors }: { draft: AssignmentDraft; set: (p: Partial<AssignmentDraft>) => void; languages: LanguageRow[]; errors: { tests?: string; starter?: string; limits?: string } }) {
  const { colors } = useTheme();
  const toggleLang = (id: string) => set({ languages: draft.languages.includes(id) ? draft.languages.filter((l) => l !== id) : [...draft.languages, id] });
  const setTest = (i: number, p: Partial<TestDraft>) => set({ tests: draft.tests.map((t, j) => (j === i ? { ...t, ...p } : t)) });
  return (
    <View style={{ gap: 16 }}>
      <Field label="Allowed languages" hint={draft.languages.length === 0 ? 'None selected: students may use any available language.' : undefined}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {languages.map((l) => (
            <Chip key={l.id} label={l.label} selected={draft.languages.includes(l.id)} onPress={() => toggleLang(l.id)} />
          ))}
        </View>
      </Field>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TextField style={{ flex: 1 }} label="Time limit (ms)" value={draft.time_limit_ms} onChangeText={(v) => set({ time_limit_ms: v })} keyboardType="number-pad" error={errors.limits} />
        <TextField style={{ flex: 1 }} label="Memory (MB)" value={draft.memory_mb} onChangeText={(v) => set({ memory_mb: v })} keyboardType="number-pad" />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text size={15}>Show hidden test results</Text>
          <Text variant="caption" color="muted">
            Students see pass or fail for hidden tests after submitting, never the inputs.
          </Text>
        </View>
        <Switch value={draft.show_hidden_results} onValueChange={(v) => set({ show_hidden_results: v })} accessibilityLabel="Show hidden test results" />
      </View>

      <Field label="Starter files" hint="Students begin with these files." error={errors.starter}>
        <View style={{ gap: 10 }}>
          {draft.starter_files.map((f, i) => (
            <View key={f.key} style={{ gap: 6, backgroundColor: colors.surface2, borderRadius: radius.field, padding: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TextField style={{ flex: 1 }} accessibilityLabel={`Starter file ${i + 1} name`} value={f.name} onChangeText={(v) => set({ starter_files: draft.starter_files.map((x, j) => (j === i ? { ...x, name: v } : x)) })} placeholder="main.py" autoCapitalize="none" autoCorrect={false} />
                <IconButton icon={Trash2} label={`Remove starter file ${i + 1}`} onPress={() => set({ starter_files: draft.starter_files.filter((_, j) => j !== i) })} />
              </View>
              <TextArea accessibilityLabel={`Starter file ${i + 1} content`} value={f.content} onChangeText={(v) => set({ starter_files: draft.starter_files.map((x, j) => (j === i ? { ...x, content: v } : x)) })} minLines={5} autoCapitalize="none" autoCorrect={false} />
            </View>
          ))}
          <Button label="Add starter file" icon={Plus} variant="secondary" compact onPress={() => set({ starter_files: [...draft.starter_files, newStarter('')] })} />
        </View>
      </Field>

      <Field label="Test cases" hint="Visible tests are shown to students. Hidden tests only count toward the grade." error={errors.tests}>
        <View style={{ gap: 10 }}>
          {draft.tests.map((t, i) => (
            <View key={t.key} style={{ gap: 8, backgroundColor: colors.surface2, borderRadius: radius.field, padding: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TextField style={{ flex: 1 }} accessibilityLabel={`Test ${i + 1} name`} value={t.name} onChangeText={(v) => setTest(i, { name: v })} />
                <TextField style={{ width: 80 }} accessibilityLabel={`Test ${i + 1} points`} value={t.points} onChangeText={(v) => setTest(i, { points: v })} keyboardType="decimal-pad" />
                <IconButton icon={Trash2} label={`Delete test ${i + 1}`} onPress={() => set({ tests: draft.tests.filter((_, j) => j !== i) })} />
              </View>
              <TextArea label="Input (stdin)" value={t.stdin} onChangeText={(v) => setTest(i, { stdin: v })} minLines={2} autoCapitalize="none" autoCorrect={false} />
              <TextArea label="Expected output" value={t.expected_stdout} onChangeText={(v) => setTest(i, { expected_stdout: v })} minLines={2} autoCapitalize="none" autoCorrect={false} />
              <Segmented<CompareMode> accessibilityLabel="Comparison mode" options={[{ value: 'trim', label: 'Trim' }, { value: 'tokens', label: 'Tokens' }, { value: 'exact', label: 'Exact' }]} value={t.compare} onChange={(v) => setTest(i, { compare: v })} />
              <Text variant="caption" color="muted">
                {t.compare === 'trim' ? 'Ignores leading and trailing whitespace.' : t.compare === 'tokens' ? 'Compares whitespace-separated words.' : 'Output must match byte for byte.'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Text size={14} style={{ flex: 1 }}>
                  Hidden from students
                </Text>
                <Switch value={t.is_hidden} onValueChange={(v) => setTest(i, { is_hidden: v })} accessibilityLabel={`Test ${i + 1} hidden`} />
              </View>
            </View>
          ))}
          <Button label="Add test case" icon={Plus} variant="secondary" compact onPress={() => set({ tests: [...draft.tests, newTest(draft.tests.length + 1)] })} />
        </View>
      </Field>
    </View>
  );
}

/** Building blocks of the code lab: console, tests, history, file tree, toolbar, sheets. Tokens only. */
import {
  Check,
  CircleAlert,
  CircleCheck,
  CircleX,
  EyeOff,
  FileCode,
  FilePlus,
  Folder,
  IndentIncrease,
  Pencil,
  Redo2,
  Search,
  Trash2,
  Undo2,
} from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';

import { APressable } from '@/components/ui/motion';
import { Badge, Button, Divider , HAIRLINE } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/forms';
import { relativeTime } from '@/lib/format';
import type { CodeRunsRow, RunResponse, TestResultView } from '@/lib/api/codelab';
import { useTheme } from '@/theme/theme-provider';
import { radius, space, TOUCH, withAlpha } from '@/theme/tokens';

import { diffOutput, formatDuration, formatMemory, stripAnsi, type DiffLine } from './console-text';
import { validateFileName } from './languages';
import type { EditorBridge } from './host-channel';
import { MONO } from './mono';
import { resultTone, RUN_STATUS_LABEL, runStatusTone, summarizeTests, testLabel } from './run-view';

// ----------------------------------------------------------------------------------------------------- console
function Block({ label, text, tone }: { label: string; text: string; tone?: 'danger' }) {
  const { colors } = useTheme();
  if (!text) return null;
  return (
    <View style={{ gap: 4 }}>
      <Text variant="caption" weight="medium" color={tone === 'danger' ? 'danger' : 'muted'}>
        {label}
      </Text>
      <View style={{ backgroundColor: colors.surface2, borderRadius: radius.thumb, padding: space.md }}>
        <Text selectable style={{ fontFamily: MONO, fontSize: 13, lineHeight: 19 }} color={tone === 'danger' ? 'danger' : 'text'}>
          {text}
        </Text>
      </View>
    </View>
  );
}

export function ConsolePanel({ run, running, label }: { run: RunResponse | null; running: boolean; label?: string }) {
  if (running) {
    return (
      <View style={{ padding: space.lg }} accessibilityLiveRegion="polite">
        <Text color="muted">Running your code...</Text>
      </View>
    );
  }
  if (!run) {
    return (
      <View style={{ padding: space.lg, gap: 4 }}>
        <Text weight="medium">Console</Text>
        <Text variant="meta" color="muted">
          Press Run to execute your program. Output, errors and compile messages appear here.
        </Text>
      </View>
    );
  }
  const compile = stripAnsi(run.compile_output);
  const out = stripAnsi(run.stdout);
  const err = stripAnsi(run.stderr);
  return (
    <View style={{ padding: space.lg, gap: space.md }} accessibilityLiveRegion="polite">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm }}>
        <Badge label={RUN_STATUS_LABEL[run.status]} tone={runStatusTone(run.status) === 'ok' ? 'ok' : runStatusTone(run.status) === 'warn' ? 'warn' : 'danger'} icon={run.status === 'ok' ? Check : CircleAlert} />
        {label ? <Text variant="caption" color="muted">{label}</Text> : null}
        <Text variant="caption" color="muted">
          {[formatDuration(run.time_ms), formatMemory(run.memory_kb), run.exit_code !== null && run.exit_code !== undefined ? `exit ${run.exit_code}` : ''].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Block label="Compiler output" text={compile} tone={run.status === 'compile_error' ? 'danger' : undefined} />
      <Block label="Output" text={out} />
      <Block label="Errors" text={err} tone="danger" />
      {!compile && !out && !err ? <Text variant="meta" color="muted">The program finished without printing anything.</Text> : null}
      {run.truncated ? <Text variant="caption" color="muted">Output was cut at 64 KB.</Text> : null}
    </View>
  );
}

// ------------------------------------------------------------------------------------------------------ tests
function DiffView({ lines }: { lines: DiffLine[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: colors.surface2, borderRadius: radius.thumb, paddingVertical: 6 }}>
      {lines.map((l, i) => (
        <View
          key={i}
          style={{
            flexDirection: 'row',
            paddingHorizontal: space.md,
            backgroundColor: l.kind === 'missing' ? withAlpha(colors.ok, 0.1) : l.kind === 'extra' ? withAlpha(colors.danger, 0.1) : 'transparent',
          }}>
          <Text style={{ fontFamily: MONO, fontSize: 12, width: 16 }} color={l.kind === 'extra' ? 'danger' : l.kind === 'missing' ? 'ok' : 'muted'}>
            {l.kind === 'extra' ? '+' : l.kind === 'missing' ? '-' : ' '}
          </Text>
          <Text selectable style={{ fontFamily: MONO, fontSize: 12, lineHeight: 18, flex: 1 }}>
            {l.text === '' ? ' ' : l.text}
          </Text>
        </View>
      ))}
      <Text variant="caption" color="muted" style={{ paddingHorizontal: space.md, paddingTop: 4 }}>
        - expected line, + your output
      </Text>
    </View>
  );
}

function TestRow({ r, index }: { r: TestResultView; index: number }) {
  const { colors } = useTheme();
  const tone = resultTone(r);
  const [open, setOpen] = useState(tone === 'fail' && index === 0);
  const detail = !r.is_hidden && (r.expected_stdout !== undefined || r.stdout !== undefined || r.stderr);
  const Icon = tone === 'pass' ? CircleCheck : tone === 'fail' ? CircleX : EyeOff;
  const label = testLabel(r, index);
  const state = tone === 'pass' ? 'passed' : tone === 'fail' ? 'failed' : 'hidden, result not shown';
  const diff = useMemo(() => (open && detail ? diffOutput(r.expected_stdout ?? '', r.stdout ?? '') : []), [open, detail, r.expected_stdout, r.stdout]);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${state}${typeof r.points === 'number' ? `, ${r.earned ?? 0} of ${r.points} points` : ''}`}
        accessibilityState={{ expanded: detail ? open : undefined, disabled: !detail }}
        disabled={!detail}
        onPress={() => setOpen((o) => !o)}
        style={{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm }}>
        <Icon size={14} strokeWidth={1.5} color={tone === 'pass' ? colors.ok : tone === 'fail' ? colors.danger : colors.muted} />
        <View style={{ flex: 1 }}>
          <Text weight="medium">{label}</Text>
          <Text variant="caption" color="muted">
            {state}
            {typeof r.time_ms === 'number' && !r.is_hidden ? ` · ${formatDuration(r.time_ms)}` : ''}
          </Text>
        </View>
        {typeof r.points === 'number' && r.points > 0 ? (
          <Text variant="meta" weight="medium" color={tone === 'pass' ? 'ok' : 'muted'}>
            {r.earned ?? 0}/{r.points}
          </Text>
        ) : null}
      </Pressable>
      {open && detail ? (
        <View style={{ paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.sm }}>
          {r.stdin ? <Block label="Input" text={stripAnsi(r.stdin)} /> : null}
          {tone === 'fail' ? <DiffView lines={diff} /> : <Block label="Output" text={stripAnsi(r.stdout)} />}
          {r.stderr ? <Block label="Errors" text={stripAnsi(r.stderr)} tone="danger" /> : null}
        </View>
      ) : null}
    </View>
  );
}

export function TestsPanel({ results, compileOutput, status, title }: { results: TestResultView[] | null; compileOutput?: string; status?: string; title?: string }) {
  if (!results) {
    return (
      <View style={{ padding: space.lg, gap: 4 }}>
        <Text weight="medium">Tests</Text>
        <Text variant="meta" color="muted">
          Press Run tests to check your code against the visible tests. Hidden tests run only when you submit.
        </Text>
      </View>
    );
  }
  const s = summarizeTests(results);
  return (
    <View accessibilityLiveRegion="polite">
      <View style={{ padding: space.lg, gap: space.sm }}>
        {title ? <Text variant="caption" color="muted">{title}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' }}>
          <Text variant="section">
            {s.visiblePassed}/{s.visibleTotal} passed
          </Text>
          {s.possible > 0 ? <Badge label={`${s.earned}/${s.possible} points`} tone={s.earned === s.possible ? 'ok' : 'neutral'} /> : null}
          {s.hidden > 0 ? <Badge label={s.hiddenPassed !== null ? `${s.hiddenPassed}/${s.hidden} hidden passed` : `${s.hidden} hidden`} icon={EyeOff} /> : null}
        </View>
        {status === 'compile_error' ? <Block label="Compiler output" text={stripAnsi(compileOutput)} tone="danger" /> : null}
      </View>
      {results.map((r, i) => (
        <View key={r.id}>
          {i > 0 ? <Divider /> : null}
          <TestRow r={r} index={i} />
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------- history
const KIND_LABEL: Record<string, string> = { run: 'Run', test: 'Tests', grade: 'Submission check' };

export function HistoryList({ runs, loading, onOpen }: { runs: CodeRunsRow[] | undefined; loading: boolean; onOpen: (r: CodeRunsRow) => void }) {
  if (loading && !runs) return <View style={{ padding: space.lg }}><Text color="muted">Loading history...</Text></View>;
  if (!runs || runs.length === 0) {
    return (
      <View style={{ padding: space.lg, gap: 4 }}>
        <Text weight="medium">No runs yet</Text>
        <Text variant="meta" color="muted">Test and submission runs you make are listed here.</Text>
      </View>
    );
  }
  return (
    <View>
      {runs.map((r, i) => {
        const tone = runStatusTone(r.status);
        const canOpen = r.results && r.results.length > 0;
        return (
          <View key={r.id}>
            {i > 0 ? <Divider /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${KIND_LABEL[r.kind] ?? r.kind}, ${RUN_STATUS_LABEL[r.status]}, ${relativeTime(r.created_at)}`}
              disabled={!canOpen}
              onPress={() => onOpen(r)}
              style={{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm }}>
              <View style={{ flex: 1 }}>
                <Text weight="medium">{KIND_LABEL[r.kind] ?? r.kind} · {r.language}</Text>
                <Text variant="caption" color="muted">{relativeTime(r.created_at)}</Text>
              </View>
              {r.total ? <Text variant="meta" weight="medium">{r.passed ?? 0}/{r.total}</Text> : null}
              <Badge label={RUN_STATUS_LABEL[r.status]} tone={tone === 'ok' ? 'ok' : tone === 'warn' ? 'warn' : 'danger'} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

// -------------------------------------------------------------------------------------------------- file tree
type TreeRow = { name: string; depth: number; folder: boolean; path: string };

export function treeRows(names: string[]): TreeRow[] {
  const sorted = [...names].sort((a, b) => a.localeCompare(b));
  const rows: TreeRow[] = [];
  const seen = new Set<string>();
  for (const n of sorted) {
    const parts = n.split('/');
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts.slice(0, i + 1).join('/');
      if (!seen.has(p)) {
        seen.add(p);
        rows.push({ name: parts[i]!, depth: i, folder: true, path: p });
      }
    }
    rows.push({ name: parts[parts.length - 1]!, depth: parts.length - 1, folder: false, path: n });
  }
  return rows;
}

export function FileTree({
  files,
  active,
  onOpen,
  onAdd,
  onRename,
  onDelete,
  locked,
  column,
}: {
  files: string[];
  active: string;
  onOpen: (name: string) => void;
  onAdd: () => void;
  onRename: (name: string) => void;
  onDelete: (name: string) => void;
  locked: boolean;
  /** Vertical tree (wide layouts) instead of a horizontal tab strip. */
  column: boolean;
}) {
  const { colors } = useTheme();
  const rows = useMemo(() => treeRows(files), [files]);
  const tab = (r: TreeRow) => {
    const sel = r.path === active;
    return (
      <APressable
        key={r.path}
        onPress={() => onOpen(r.path)}
        accessibilityRole="tab"
        accessibilityLabel={r.path}
        accessibilityState={{ selected: sel }}
        style={{
          minHeight: TOUCH - 8,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: space.md,
          borderRadius: radius.pill,
          backgroundColor: sel ? colors.accentSoft : 'transparent',
        }}>
        <FileCode size={14} color={sel ? colors.text : colors.muted} strokeWidth={1.5} />
        <Text variant="meta" weight={sel ? 'medium' : 'regular'} color={sel ? 'text' : 'muted'} numberOfLines={1}>
          {r.path}
        </Text>
      </APressable>
    );
  };
  const actions = !locked ? (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <IconAction icon={FilePlus} label="Add file" onPress={onAdd} />
      <IconAction icon={Pencil} label={`Rename ${active}`} onPress={() => onRename(active)} />
      <IconAction icon={Trash2} label={`Delete ${active}`} onPress={() => onDelete(active)} disabled={files.length <= 1} />
    </View>
  ) : null;

  if (column) {
    return (
      <View style={{ width: 200, borderRightWidth: HAIRLINE, borderRightColor: colors.divider }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.md, paddingVertical: 4 }}>
          <Text variant="caption" weight="medium" color="muted">Files</Text>
          {actions}
        </View>
        <ScrollView accessibilityRole="tablist">
          {rows.map((r) =>
            r.folder ? (
              <View key={r.path} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: space.md + r.depth * 12, minHeight: 32 }}>
                <Folder size={14} color={colors.muted} strokeWidth={1.5} />
                <Text variant="meta" color="muted">{r.name}</Text>
              </View>
            ) : (
              <View key={r.path} style={{ paddingLeft: r.depth * 12, paddingHorizontal: 4 }}>{tab(r)}</View>
            ),
          )}
        </ScrollView>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: HAIRLINE, borderBottomColor: colors.divider }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={{ gap: 4, padding: 4, alignItems: 'center' }} style={{ flex: 1 }}>
        {rows.filter((r) => !r.folder).map(tab)}
      </ScrollView>
      {actions}
    </View>
  );
}

function IconAction({ icon: Icon, label, onPress, disabled }: { icon: typeof Pencil; label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <APressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={{ width: TOUCH - 6, height: TOUCH - 6, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}>
      <Icon size={14} color={colors.text2} strokeWidth={1.5} />
    </APressable>
  );
}

// ------------------------------------------------------------------------------------------------ name sheet
export function NameSheet({
  visible,
  title,
  initial,
  existing,
  renaming,
  confirmLabel,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  title: string;
  initial: string;
  existing: string[];
  renaming?: string;
  confirmLabel: string;
  onClose: () => void;
  onSubmit: (name: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setValue(initial);
      setTouched(false);
    }
  }
  const check = validateFileName(value, existing, { renaming });
  const submit = () => {
    setTouched(true);
    if (check.ok) onSubmit(value.trim());
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={{ gap: space.lg, paddingBottom: space.md }}>
        <TextField
          label="File name"
          value={value}
          onChangeText={(v) => {
            setValue(v);
            setTouched(true);
          }}
          placeholder="e.g. utils.py or lib/helpers.c"
          autoCapitalize="none"
          autoCorrect={false}
          error={touched && !check.ok ? check.reason : null}
          onSubmitEditing={submit}
        />
        <Button label={confirmLabel} onPress={submit} disabled={touched && !check.ok} full />
      </View>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------------------------- toolbar
const KEYS: { label: string; text: string; a11y: string }[] = [
  { label: '(', text: '(', a11y: 'open parenthesis' },
  { label: ')', text: ')', a11y: 'close parenthesis' },
  { label: '[', text: '[', a11y: 'open bracket' },
  { label: ']', text: ']', a11y: 'close bracket' },
  { label: '{', text: '{', a11y: 'open brace' },
  { label: '}', text: '}', a11y: 'close brace' },
  { label: '"', text: '"', a11y: 'double quote' },
  { label: "'", text: "'", a11y: 'single quote' },
  { label: ';', text: ';', a11y: 'semicolon' },
  { label: ':', text: ':', a11y: 'colon' },
  { label: '<', text: '<', a11y: 'less than' },
  { label: '>', text: '>', a11y: 'greater than' },
  { label: '=', text: '=', a11y: 'equals' },
  { label: '_', text: '_', a11y: 'underscore' },
];

/** Mobile-friendly key row: tab, undo/redo, find and common punctuation (always inserted as 1-character edits). */
export function EditorToolbar({ onCommand, disabled }: { onCommand: (cmd: Parameters<EditorBridge['command']>[0], text?: string) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  const btn = (key: string, label: string, onPress: () => void, content: ReactNode, wide?: boolean) => (
    <APressable
      key={key}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minWidth: wide ? TOUCH : 38,
        height: TOUCH - 6,
        paddingHorizontal: 8,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.pill,
        backgroundColor: colors.surface2,
        opacity: disabled ? 0.45 : 1,
      }}>
      {content}
    </APressable>
  );
  return (
    <View style={{ borderTopWidth: HAIRLINE, borderTopColor: colors.divider }}>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, padding: 6, alignItems: 'center' }}>
        {btn('tab', 'Indent', () => onCommand('indent'), <IndentIncrease size={14} color={colors.text} strokeWidth={1.5} />, true)}
        {btn('undo', 'Undo', () => onCommand('undo'), <Undo2 size={14} color={colors.text} strokeWidth={1.5} />, true)}
        {btn('redo', 'Redo', () => onCommand('redo'), <Redo2 size={14} color={colors.text} strokeWidth={1.5} />, true)}
        {btn('find', 'Find in file', () => onCommand('find'), <Search size={14} color={colors.text} strokeWidth={1.5} />, true)}
        <View style={{ width: HAIRLINE, height: 22, backgroundColor: colors.border }} />
        {KEYS.map((k) =>
          btn(
            k.text,
            k.a11y,
            () => onCommand('insert', k.text),
            <Text style={{ fontFamily: MONO, fontSize: 15 }} weight="medium">
              {k.label}
            </Text>,
          ),
        )}
      </ScrollView>
    </View>
  );
}

export const showToolbarByDefault = Platform.OS !== 'web';

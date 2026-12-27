/**
 * CodeTestBench (professor): try an existing code assignment like a student would. Runs the visible tests and the
 * hidden ones too (staff see every result), with free runs and custom input. Nothing is recorded or submitted.
 * Use inside the assignment composer after the assignment and its test cases are saved.
 */
import { FlaskConical, Play } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ErrorState } from '@/components/ui/feedback';
import { Segmented, TextArea } from '@/components/ui/forms';
import { useBreakpoint } from '@/components/ui/layout';
import { Button, Chip, Note , HAIRLINE } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useLanguages, type Files } from '@/lib/api/codelab';
import { useTheme } from '@/theme/theme-provider';
import { radius, space } from '@/theme/tokens';

import { CodeEditor } from './CodeEditor';
import { DEFAULT_POLICY } from './editor-src/protocol';
import type { EditorBridge } from './host-channel';
import { allowedLanguages, editorModeFor, ensureEntry, langInfo } from './languages';
import { ConsolePanel, TestsPanel } from './lab-parts';
import { useCodeRunner } from './use-code-runner';

export type CodeTestBenchProps = {
  /** A saved code assignment (tests are read from the server). */
  assignmentId: string;
  /** `settings.languages` of the assignment (empty = all enabled languages). */
  languages?: string[];
  /** Starter files to begin with; defaults to a hello-world of the chosen language. */
  starterFiles?: Files;
};

export function CodeTestBench({ assignmentId, languages, starterFiles }: CodeTestBenchProps) {
  const { colors } = useTheme();
  const bp = useBreakpoint();
  const langs = useLanguages();
  const options = useMemo(() => allowedLanguages(languages, langs.data ?? []), [languages, langs.data]);
  const [language, setLanguage] = useState<string>('');
  const lang = language || options[0]?.id || '';
  const bridge = useRef<EditorBridge | null>(null);
  const [initial] = useState<Files>(() => (starterFiles && Object.keys(starterFiles).length ? starterFiles : {}));
  const filesRef = useRef<Files>(initial);
  const [stdin, setStdin] = useState('');
  const [pane, setPane] = useState<'tests' | 'console'>('tests');
  const [sheet, setSheet] = useState(false);

  const collect = useCallback(async (): Promise<Files> => {
    try {
      if (bridge.current?.ready) filesRef.current = (await bridge.current.getFiles()).files;
    } catch {
      // keep the mirrored copy
    }
    return filesRef.current;
  }, []);
  const runner = useCodeRunner({ assignmentId, language: lang, collect });

  if (langs.isError && !langs.data) return <ErrorState error={langs.error} onRetry={() => langs.refetch()} />;
  if (!langs.data) return <Text color="muted">Loading languages...</Text>;
  if (options.length === 0) return <Note>No language is enabled for this assignment.</Note>;

  const files: Files = Object.keys(initial).length ? initial : ensureEntry({}, lang);
  const active = Object.keys(files).sort().includes(langInfo(lang).entry) ? langInfo(lang).entry : Object.keys(files).sort()[0]!;
  const switchTo = (id: string) => {
    setSheet(false);
    setLanguage(id);
    const next = Object.keys(initial).length ? initial : ensureEntry({}, id);
    bridge.current?.setFiles(next, Object.keys(next).sort()[0]);
    bridge.current?.setLanguage(editorModeFor(id, options.find((o) => o.id === id)?.mode));
    filesRef.current = next;
  };
  const height = Math.min(520, Math.max(300, Math.round(bp.height * 0.45)));

  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
        <Chip label={options.find((o) => o.id === lang)?.label ?? lang} selected onPress={() => setSheet(true)} />
        <Text variant="caption" color="muted" style={{ flex: 1 }}>
          Test bench: nothing here is saved or submitted. Hidden tests are shown to you.
        </Text>
      </View>
      <View style={{ height, borderRadius: radius.thumb, overflow: 'hidden', borderWidth: HAIRLINE, borderColor: colors.border }}>
        <CodeEditor
          ref={bridge}
          initialFiles={files}
          initialActive={active}
          mode={editorModeFor(lang, options.find((o) => o.id === lang)?.mode)}
          policy={{ ...DEFAULT_POLICY, block: false }}
          onChange={(n, c) => (filesRef.current = { ...filesRef.current, [n]: c })}
          onShortcut={(k) => (k === 'run' ? void runner.doRun(stdin) : k === 'test' ? void runner.doTest() : undefined)}
        />
      </View>
      <TextArea label="Input (stdin)" value={stdin} onChangeText={setStdin} minLines={2} placeholder="Optional" maxLength={65000} />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button label="Run" icon={Play} variant="secondary" loading={runner.busy === 'run'} disabled={runner.busy !== null} onPress={() => (setPane('console'), void runner.doRun(stdin))} />
        <Button label="Run all tests" icon={FlaskConical} loading={runner.busy === 'test'} disabled={runner.busy !== null} onPress={() => (setPane('tests'), void runner.doTest())} />
      </View>
      {runner.problem ? <Note>{runner.problem.message}</Note> : null}
      <Segmented<'tests' | 'console'>
        accessibilityLabel="Results"
        options={[
          { value: 'tests', label: 'Tests' },
          { value: 'console', label: 'Console' },
        ]}
        value={pane}
        onChange={setPane}
      />
      <View style={{ borderRadius: radius.thumb, backgroundColor: colors.surface, borderWidth: HAIRLINE, borderColor: colors.border, maxHeight: 460 }}>
        <ScrollView nestedScrollEnabled>
          {pane === 'tests' ? (
            runner.busy === 'test' ? (
              <View style={{ padding: space.lg }}><Text color="muted">Running every test...</Text></View>
            ) : (
              <TestsPanel results={runner.test?.results ?? null} status={runner.test?.status} compileOutput={runner.test?.compile_output} />
            )
          ) : (
            <ConsolePanel run={runner.run} running={runner.busy === 'run'} />
          )}
        </ScrollView>
      </View>
      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Language">
        {options.map((o) => (
          <SheetAction key={o.id} label={o.label} subtitle={o.version} selected={o.id === lang} onPress={() => switchTo(o.id)} />
        ))}
      </Sheet>
    </View>
  );
}

export default CodeTestBench;

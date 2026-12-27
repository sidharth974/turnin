/**
 * CodeLabPanel: the in-app code environment for `kind = code` assignments (files, editor, run, tests, submit).
 * Same component on web and mobile. See docs/APP_GUIDE.md section 13.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Check, Cloud, CloudOff, Clock, FlaskConical, Lock, Minus, Play, Plus, RotateCcw, Send, Settings2, ShieldCheck, Type } from 'lucide-react-native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLatest } from './use-latest';import { Platform, ScrollView, View, type LayoutChangeEvent } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { ErrorState } from '@/components/ui/feedback';
import { TextArea } from '@/components/ui/forms';
import { Tabs } from '@/components/ui/tabs';
import { useBreakpoint } from '@/components/ui/layout';
import { Badge, Button, Chip, HAIRLINE, IconButton, Note } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { CountdownLabel } from '@/components/ui/countdown-label';
import {
  useCodeRuns,
  useLanguages,
  useSaveCodeDraft,
  type AssignmentRow,
  type CodeRunsRow,
  type Files,
  type MySubmissionRow,
  type SubmitResult,
  type TestResultView,
} from '@/lib/api/codelab';
import { useMe } from '@/lib/api/profile';
import { errorCode, errorMessage } from '@/lib/errors';
import { rpc } from '@/lib/api/core';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius, space } from '@/theme/tokens';

import { CodeEditor } from './CodeEditor';
import { DEFAULT_POLICY, type EditorPolicy } from './editor-src/protocol';
import type { EditorBridge } from './host-channel';
import { allowedLanguages, editorModeFor, ensureEntry, fitsLanguage, langInfo, LANGS, totalBytes } from './languages';
import { ConsolePanel, EditorToolbar, FileTree, HistoryList, NameSheet, TestsPanel } from './lab-parts';
import { PASTE_ALLOWED_HINT, PASTE_BLOCKED_NOTICE, PASTE_POLICY_HINT, blockedSummary } from './paste-notice';
import { cutoffOf, isPastCutoff, RUN_STATUS_LABEL, runStatusTone, summarizeTests } from './run-view';
import { useCodeRunner } from './use-code-runner';
import { useEditorTelemetry } from './use-editor-telemetry';

export type CodeLabPanelProps = {
  assignment: AssignmentRow;
  submission: MySubmissionRow | null;
  /** Called after a successful submit with the receipt (hash, version, score). */
  onSubmitted: (receipt: SubmitResult) => void;
  /** Show the code read-only (e.g. a graded submission). */
  readOnly?: boolean;
  /** Called after the student reopens a submitted assignment for editing (`unsubmit`). */
  onUnsubmitted?: () => void;
};

type SaveState = 'idle' | 'saving' | 'saved' | 'offline' | 'error';
type PaneTab = 'code' | 'console' | 'tests' | 'history';

const FONT_KEY = 'turnin.editor_font';
const localKey = (id: string) => `turnin.codedraft.${id}`;
const AUTOSAVE_MS = 2500;
const RETRY_MS = 15_000;

type Boot = { language: string; files: Files; active: string; recovered: boolean };

function initialActive(files: Files, language: string): string {
  const names = Object.keys(files).sort();
  const entry = langInfo(language).entry;
  return names.includes(entry) ? entry : (names[0] ?? entry);
}

export function CodeLabPanel({ assignment, submission, onSubmitted, readOnly, onUnsubmitted }: CodeLabPanelProps) {
  const { colors } = useTheme();
  const toast = useToast();
  const bp = useBreakpoint();
  const me = useMe();
  const isStudent = me.data?.role === 'student';
  const langs = useLanguages();
  const options = useMemo(() => allowedLanguages(assignment.settings.languages, langs.data ?? []), [assignment.settings.languages, langs.data]);

  // ------------------------------------------------------------------ boot (server draft, local backup, starter)
  const [boot, setBoot] = useState<Boot | null>(null);
  useEffect(() => {
    if (boot || !langs.data) return;
    let alive = true;
    (async () => {
      let language = submission?.code?.language ?? '';
      let files: Files = submission?.code?.files && Object.keys(submission.code.files).length ? submission.code.files : {};
      let recovered = false;
      if (isStudent && !readOnly && submission?.status !== 'submitted' && submission?.status !== 'graded') {
        try {
          const raw = await AsyncStorage.getItem(localKey(assignment.id));
          if (raw) {
            const l = JSON.parse(raw) as { language?: string; files?: Files; savedAt?: number };
            const serverAt = submission?.updated_at ? Date.parse(submission.updated_at) : 0;
            if (l.files && l.language && Object.keys(l.files).length && (l.savedAt ?? 0) > serverAt && JSON.stringify(l.files) !== JSON.stringify(files)) {
              files = l.files;
              language = l.language;
              recovered = true;
            }
          }
        } catch {
          // ignore unreadable backup
        }
      }
      if (!language || (options.length && !options.some((o) => o.id === language))) language = options[0]?.id ?? language ?? '';
      if (Object.keys(files).length === 0) {
        const starter = assignment.starter_files ?? {};
        files = Object.keys(starter).length ? { ...starter } : ensureEntry({}, language);
      }
      if (alive) setBoot({ language, files, active: initialActive(files, language), recovered });
    })();
    return () => {
      alive = false;
    };
  }, [boot, langs.data, options, submission, assignment.id, assignment.starter_files, isStudent, readOnly]);

  if (langs.isError && !langs.data) return <ErrorState error={langs.error} onRetry={() => langs.refetch()} />;
  if (!boot) {
    return (
      <View style={{ padding: space.xl, alignItems: 'center' }} accessibilityLiveRegion="polite">
        <Text color="muted">Opening the editor...</Text>
      </View>
    );
  }
  if (options.length === 0) {
    return <Note>No programming language is enabled for this assignment yet. Ask your professor.</Note>;
  }
  void colors;
  void toast;
  return <Lab {...{ assignment, submission, onSubmitted, readOnly, onUnsubmitted, boot, options, isStudent }} bp={bp} />;
}

// ======================================================================================================= the lab
function Lab({
  assignment,
  submission,
  onSubmitted,
  readOnly,
  onUnsubmitted,
  boot,
  options,
  isStudent,
  bp,
}: CodeLabPanelProps & { boot: Boot; options: ReturnType<typeof allowedLanguages>; isStudent: boolean; bp: ReturnType<typeof useBreakpoint> }) {
  const { colors } = useTheme();
  const toast = useToast();
  const bridge = useRef<EditorBridge | null>(null);
  const [language, setLanguage] = useState(boot.language);
  const filesRef = useRef<Files>(boot.files);
  const [submitBytes, setSubmitBytes] = useState(0);
  const [fileNames, setFileNames] = useState<string[]>(Object.keys(boot.files).sort());
  const [active, setActive] = useState(boot.active);
  const [stdin, setStdin] = useState('');
  const [tab, setTab] = useState<PaneTab>('code');
  const [sideTab, setSideTab] = useState<Exclude<PaneTab, 'code'>>('console');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [fontSize, setFontSize] = useState(14);
  const [sheet, setSheet] = useState<null | 'lang' | 'settings' | 'submit' | 'add' | 'rename'>(null);
  const [renameTarget, setRenameTarget] = useState('');
  const [notice, setNotice] = useState<string | null>(boot.recovered ? 'Restored your unsaved work from this device.' : null);
  const [historyRun, setHistoryRun] = useState<CodeRunsRow | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [receipt, setReceipt] = useState<SubmitResult | null>(null);
  const [editorReady, setEditorReady] = useState(false);
  const [cw, setCw] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    AsyncStorage.getItem(FONT_KEY).then((v) => {
      const n = Number(v);
      if (n >= 11 && n <= 24) setFontSize(n);
    }).catch(() => {});
  }, []);

  const policy = useMemo<EditorPolicy>(() => ({ ...DEFAULT_POLICY, block: assignment.settings.paste_policy === 'block' }), [assignment.settings.paste_policy]);
  const cutoff = cutoffOf(assignment);
  const pastCutoff = isStudent && isPastCutoff(cutoff, now);
  const submitted = !!receipt || submission?.status === 'submitted' || submission?.status === 'graded';
  const notOpen = isStudent && (assignment.status === 'draft' || assignment.status === 'scheduled');
  const closed = isStudent && assignment.status === 'closed';
  const graded = submission?.status === 'graded';
  const published = !notOpen && !closed;
  const canEdit = !readOnly && published && !pastCutoff && (!isStudent || !submitted);
  const canRun = published && !pastCutoff && !readOnly;
  const canSubmit = isStudent && canEdit;
  const mode = editorModeFor(language, options.find((o) => o.id === language)?.mode);
  const visibleTests = assignment.visible_tests ?? [];
  const history = useCodeRuns(assignment.id, { limit: 25 });
  const saveDraft = useSaveCodeDraft();
  const gradeRun = useMemo(() => (history.data ?? []).find((r) => r.kind === 'grade' && r.results && r.results.length > 0) ?? null, [history.data]);
  const shownGrade = useRef(false);
  useEffect(() => {
    if (!canRun && gradeRun && !shownGrade.current) {
      shownGrade.current = true;
      setSideTab('tests');
    }
  }, [canRun, gradeRun]);

  // ------------------------------------------------------------------ telemetry (students only)
  const telemetry = useEditorTelemetry(assignment.id, {
    enabled: isStudent && canEdit,
    getContent: () => ({ files: filesRef.current }),
  });
  const tel = useLatest(telemetry);

  // ------------------------------------------------------------------ files <-> editor
  const collect = useCallback(async (): Promise<Files> => {
    try {
      if (bridge.current?.ready) {
        const r = await bridge.current.getFiles();
        filesRef.current = r.files;
        setFileNames(Object.keys(r.files).sort());
      }
    } catch {
      // fall back to the last mirrored copy
    }
    return filesRef.current;
  }, []);

  const runner = useCodeRunner({ assignmentId: assignment.id, language, collect });

  // draft autosave, offline safe
  const lastSavedKey = useRef(JSON.stringify({ language: boot.language, files: boot.files }));
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const langRef = useLatest(language);
  const saveNowRef = useRef<(opts?: { quiet?: boolean }) => Promise<boolean>>(async () => true);

  const persistLocal = useCallback(() => {
    if (!isStudent) return;
    AsyncStorage.setItem(localKey(assignment.id), JSON.stringify({ language: langRef.current, files: filesRef.current, savedAt: Date.now() })).catch(() => {});
  }, [assignment.id, isStudent, langRef]);

  const saveNow = useCallback(
    async (opts: { quiet?: boolean } = {}): Promise<boolean> => {
      if (!isStudent || !canEdit) return true;
      const files = await collect();
      const key = JSON.stringify({ language: langRef.current, files });
      if (key === lastSavedKey.current) {
        setDirty(false);
        return true;
      }
      if (totalBytes(files) > 256 * 1024) {
        setSaveState('error');
        if (!opts.quiet) toast.error('Your code is larger than 256 KB and cannot be saved.');
        return false;
      }
      setSaveState('saving');
      try {
        await saveDraft.mutateAsync({ assignmentId: assignment.id, code: { language: langRef.current, files } });
        lastSavedKey.current = key;
        setSaveState('saved');
        setSavedAt(Date.now());
        setDirty(false);
        AsyncStorage.removeItem(localKey(assignment.id)).catch(() => {});
        if (!opts.quiet) toast.success('Saved');
        return true;
      } catch (e) {
        const code = errorCode(e);
        if (code === 'deadline_passed' || code === 'already_submitted' || code === 'submission_immutable') {
          setSaveState('error');
          setNotice(errorMessage(e));
          return false;
        }
        persistLocal();
        setSaveState(code === null || /connection|network/i.test(errorMessage(e)) ? 'offline' : 'error');
        if (!opts.quiet) toast.error(errorMessage(e));
        retryTimer.current = setTimeout(() => void saveNowRef.current({ quiet: true }), RETRY_MS);
        return false;
      }
    },
    [isStudent, canEdit, collect, saveDraft, assignment.id, toast, persistLocal, langRef],
  );
  useLayoutEffect(() => {
    saveNowRef.current = saveNow;
  });

  const onEditorChange = useCallback(
    (name: string, content: string) => {
      filesRef.current = { ...filesRef.current, [name]: content };
      setDirty(true);
      persistLocal();
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void saveNowRef.current({ quiet: true }), AUTOSAVE_MS);
    },
    [persistLocal],
  );
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (retryTimer.current) clearTimeout(retryTimer.current);
      void saveNowRef.current({ quiet: true });
    },
    [],
  );
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onOnline = () => void saveNowRef.current({ quiet: true });
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  // ------------------------------------------------------------------ file management
  const syncNames = (files: Files) => {
    filesRef.current = files;
    setFileNames(Object.keys(files).sort());
    setDirty(true);
    persistLocal();
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void saveNowRef.current({ quiet: true }), AUTOSAVE_MS);
  };
  const openFile = (name: string) => {
    setActive(name);
    bridge.current?.openFile(name);
  };
  const addFile = (name: string) => {
    bridge.current?.addFile(name, '');
    syncNames({ ...filesRef.current, [name]: '' });
    setActive(name);
    setSheet(null);
    if (!fitsLanguage(name, language)) toast.show(`That file does not look like ${langInfo(language).exts.map((e) => '.' + e).join(' / ')}.`);
  };
  const renameFile = (to: string) => {
    const from = renameTarget;
    if (to === from) return setSheet(null);
    bridge.current?.renameFile(from, to);
    const next: Files = {};
    for (const [k, v] of Object.entries(filesRef.current)) next[k === from ? to : k] = v;
    syncNames(next);
    if (active === from) setActive(to);
    setSheet(null);
  };
  const deleteFile = async (name: string) => {
    if (fileNames.length <= 1) return;
    const ok = await confirm(`Delete ${name}?`, 'This removes the file from your code. You can undo only by retyping it.', { confirmLabel: 'Delete', destructive: true });
    if (!ok) return;
    bridge.current?.deleteFile(name);
    const next = { ...filesRef.current };
    delete next[name];
    syncNames(next);
    if (active === name) setActive(Object.keys(next).sort()[0] ?? '');
  };

  const isUntouchedTemplate = (files: Files, lang: string) => {
    const names = Object.keys(files);
    const info = langInfo(lang);
    return names.length === 0 || (names.length === 1 && names[0] === info.entry && (files[info.entry] === info.hello || files[info.entry]!.trim() === ''));
  };
  const switchLanguage = (id: string) => {
    setSheet(null);
    if (id === language) return;
    const files = filesRef.current;
    const old = language;
    setLanguage(id);
    langRef.current = id;
    const starter = assignment.starter_files ?? {};
    if (isUntouchedTemplate(files, old) && Object.keys(starter).length === 0) {
      const next = ensureEntry({}, id);
      bridge.current?.setFiles(next, Object.keys(next)[0]);
      bridge.current?.setLanguage(editorModeFor(id, options.find((o) => o.id === id)?.mode));
      syncNames(next);
      setActive(Object.keys(next)[0]!);
    } else {
      bridge.current?.setLanguage(editorModeFor(id, options.find((o) => o.id === id)?.mode));
      setDirty(true);
      persistLocal();
      if (!Object.keys(files).some((n) => fitsLanguage(n, id))) toast.show(`None of your files looks like ${options.find((o) => o.id === id)?.label}. Rename or add one (entry file: ${langInfo(id).entry}).`);
    }
  };

  const resetStarter = async () => {
    setSheet(null);
    const ok = await confirm('Reset to the starter code?', 'Your current code in all files will be replaced. This cannot be undone.', { confirmLabel: 'Reset', destructive: true });
    if (!ok) return;
    const starter = assignment.starter_files ?? {};
    const next = Object.keys(starter).length ? { ...starter } : ensureEntry({}, language);
    const act = initialActive(next, language);
    bridge.current?.setFiles(next, act);
    syncNames(next);
    setActive(act);
    toast.show('Starter code restored');
  };

  const changeFont = (delta: number) => {
    const n = Math.min(24, Math.max(11, fontSize + delta));
    setFontSize(n);
    AsyncStorage.setItem(FONT_KEY, String(n)).catch(() => {});
  };

  // ------------------------------------------------------------------ actions
  const run = async () => {
    if (!canRun) return;
    setTab('console');
    setSideTab('console');
    tel.current.recordRun();
    await runner.doRun(stdin);
    if (isStudent && canEdit) void saveNow({ quiet: true });
  };
  const runTests = async () => {
    if (!canRun) return;
    if (visibleTests.length === 0) {
      toast.show('This assignment has no visible tests. Use Run with your own input.');
      return;
    }
    setTab('tests');
    setSideTab('tests');
    setHistoryRun(null);
    tel.current.recordRun();
    await runner.doTest();
  };
  const openSubmit = async () => {
    if (!canSubmit) return;
    const files = await collect();
    setSubmitBytes(totalBytes(files));
    runner.clearSubmitted();
    setSheet('submit');
  };
  const doSubmit = async () => {
    tel.current.snapshotNow();
    await tel.current.flush();
    const res = await runner.doSubmit();
    if (res) {
      setReceipt(res.submission);
      setDirty(false);
      AsyncStorage.removeItem(localKey(assignment.id)).catch(() => {});
    }
  };
  const closeSubmit = () => {
    setSheet(null);
    if (runner.submitted) onSubmitted(runner.submitted.submission);
  };
  const reopen = async () => {
    const ok = await confirm('Edit your submission again?', 'It will go back to draft. You must submit again before the deadline.', { confirmLabel: 'Edit again' });
    if (!ok) return;
    try {
      await rpc('unsubmit', { p_assignment: assignment.id });
      setReceipt(null);
      onUnsubmitted?.();
      toast.success('Your submission is open for editing');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  // web keyboard shortcuts for focus outside the editor (inside it the editor reports them)
  const actionsRef = useLatest({ run, runTests, save: () => saveNow() });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        void (e.shiftKey ? actionsRef.current.runTests() : actionsRef.current.run());
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        void actionsRef.current.save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actionsRef]);

  // ------------------------------------------------------------------ view pieces
  // Layout follows the width of this panel (not the window): the screen may give us a reading column.
  const layout: 'side' | 'under' | 'tabs' = cw >= 960 ? 'side' : cw >= 600 ? 'under' : 'tabs';
  const height = layout === 'tabs' ? Math.min(620, Math.max(380, Math.round(bp.height * 0.58))) : Math.min(760, Math.max(520, bp.height - 240));
  const showEditor = layout !== 'tabs' || tab === 'code';
  const sidePane = Math.round(Math.max(320, Math.min(420, cw * 0.36)));
  const stats = telemetry.stats;
  const status =
    saveState === 'saving'
      ? { icon: Cloud, text: 'Saving...', tone: 'muted' as const }
      : saveState === 'offline'
        ? { icon: CloudOff, text: 'Offline: saved on this device', tone: 'warn' as const }
        : saveState === 'error'
          ? { icon: CloudOff, text: 'Not saved', tone: 'danger' as const }
          : dirty
            ? { icon: Cloud, text: 'Unsaved changes', tone: 'muted' as const }
            : saveState === 'saved' || savedAt
              ? { icon: Check, text: 'Saved', tone: 'muted' as const }
              : null;

  const header = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, paddingBottom: space.sm }}>
      <Chip label={options.find((o) => o.id === language)?.label ?? language} onPress={() => canEdit && setSheet('lang')} />
      {isStudent && status ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessibilityLiveRegion="polite">
          <status.icon size={14} color={status.tone === 'danger' ? colors.danger : status.tone === 'warn' ? colors.warn : colors.muted} />
          <Text variant="caption" color={status.tone}>
            {status.text}
          </Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }} />
      {isStudent && assignment.due_at && !submitted ? <CountdownLabel iso={assignment.due_at} /> : null}
      <IconButton icon={Settings2} label="Editor settings" onPress={() => setSheet('settings')} />
    </View>
  );

  const banner = (() => {
    if (readOnly) return null;
    if (notOpen) {
      return (
        <Note>
          <Clock size={14} color={colors.text2} strokeWidth={1.5} /> Not open yet. You can read the starter code, but running and submitting unlock when your professor publishes this assignment.
        </Note>
      );
    }
    if (isStudent && submitted) {
      const r = receipt ?? (submission && submission.receipt_hash ? { version: submission.version, receipt_hash: submission.receipt_hash } : null);
      const lead = graded
        ? 'Graded. This is the code you submitted, shown read-only; your results are under Tests.'
        : closed || pastCutoff
          ? 'Closed. This is the code you submitted, shown read-only.'
          : 'Submitted';
      return (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, paddingVertical: space.sm }}>
          <ShieldCheck size={16} color={colors.accentInk} strokeWidth={1.5} />
          <Text variant="meta" color="text2" style={{ flex: 1 }}>
            {lead}
            {r ? ` Version ${r.version}, receipt ${r.receipt_hash.slice(0, 12)}...` : ''}
            {!graded && !closed && !pastCutoff ? '. Your code is locked.' : ''}
          </Text>
          {assignment.allow_resubmit && !graded && !closed && !pastCutoff ? <Button label="Edit again" variant="secondary" compact onPress={reopen} /> : null}
        </View>
      );
    }
    if (closed || pastCutoff) {
      return (
        <Note>
          <Lock size={14} color={colors.text2} strokeWidth={1.5} /> {closed ? 'This assignment is closed, so the code is read-only.' : 'The deadline has passed, so this code is read-only. Late submissions are closed.'}
          {!submitted && isStudent ? ' You did not submit.' : ''}
        </Note>
      );
    }
    return null;
  })();

  const pasteNote = isStudent && canEdit ? (
    <Text variant="caption" color="muted" style={{ paddingTop: 4 }}>
      {policy.block ? PASTE_POLICY_HINT : PASTE_ALLOWED_HINT}
      {stats.pasteAttempts > 0 ? ` ${blockedSummary(stats.blocked, stats.pasteAttempts)}.` : ''}
    </Text>
  ) : null;

  const editorPane = (
    <View style={{ flex: 1, flexDirection: 'column', display: showEditor ? 'flex' : 'none', minWidth: 0, borderRadius: radius.field, overflow: 'hidden', borderWidth: HAIRLINE, borderColor: colors.border, backgroundColor: colors.bg }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <FileTree column={false} files={fileNames} active={active} onOpen={openFile} onAdd={() => setSheet('add')} onRename={(n) => (setRenameTarget(n), setSheet('rename'))} onDelete={deleteFile} locked={!canEdit} />
        <View style={{ flex: 1, minHeight: 240 }}>
          <CodeEditor
            ref={bridge}
            initialFiles={boot.files}
            initialActive={boot.active}
            mode={mode}
            readOnly={!canEdit}
            policy={policy}
            fontSize={fontSize}
            onReady={() => setEditorReady(true)}
            onChange={onEditorChange}
            onTyped={(n) => tel.current.recordTyped(n)}
            onBlocked={(chars) => {
              tel.current.recordBlocked(chars);
              setNotice(PASTE_BLOCKED_NOTICE);
            }}
            onBurst={(n) => tel.current.recordBurst(n)}
            onShortcut={(k) => (k === 'run' ? void run() : k === 'test' ? void runTests() : void saveNow())}
            onError={() => setNotice('The editor reported a problem. Your code is kept; reload this screen if it does not recover.')}
            testID="code-editor"
          />
        </View>
        {(Platform.OS !== 'web' || layout === 'tabs') && canEdit ? <EditorToolbar onCommand={(c, t) => bridge.current?.command(c, t)} disabled={!editorReady} /> : null}
      </View>
    </View>
  );

  const solved = runner.test ? summarizeTests(runner.test.results) : null;
  void solved;
  const consoleBody = (
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: space.lg }}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.lg, display: canRun ? 'flex' : 'none' }}>
        <TextArea label="Input (stdin)" hint="Typed into your program when it reads input." value={stdin} onChangeText={setStdin} minLines={2} placeholder="Optional" maxLength={65000} editable={canRun} />
      </View>
      {runner.problem ? (
        <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
          <Note>{runner.problem.message}</Note>
        </View>
      ) : null}
      <ConsolePanel run={runner.run} running={runner.busy === 'run'} />
    </ScrollView>
  );
  const testsBody = (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: space.lg }}>
      {runner.problem && runner.busy === null && sideTab === 'tests' ? (
        <View style={{ paddingHorizontal: space.lg, paddingTop: space.lg }}>
          <Note>{runner.problem.message}</Note>
        </View>
      ) : null}
      {runner.busy === 'test' ? (
        <View style={{ padding: space.lg }} accessibilityLiveRegion="polite"><Text color="muted">Running the tests...</Text></View>
      ) : historyRun ? (
        <TestsPanel results={historyRun.results as unknown as TestResultView[]} status={historyRun.status} title={`Run from ${new Date(historyRun.created_at).toLocaleString()}`} />
      ) : !runner.test && gradeRun ? (
        <TestsPanel results={gradeRun.results as unknown as TestResultView[]} status={gradeRun.status} title={`Submission check, ${new Date(gradeRun.created_at).toLocaleString()}`} />
      ) : (
        <TestsPanel results={runner.test?.results ?? null} status={runner.test?.status} compileOutput={runner.test?.compile_output} />
      )}
    </ScrollView>
  );
  const historyBody = (
    <ScrollView style={{ flex: 1 }}>
      <HistoryList
        runs={history.data}
        loading={history.isLoading}
        onOpen={(r) => {
          setHistoryRun(r);
          setTab('tests');
          setSideTab('tests');
        }}
      />
    </ScrollView>
  );
  const paneBody = (t: Exclude<PaneTab, 'code'>) => (t === 'console' ? consoleBody : t === 'tests' ? testsBody : historyBody);

  const actions = canRun || canSubmit ? (
    <View
      style={[
        { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', alignItems: 'center', paddingVertical: space.xs, backgroundColor: colors.bg },
        Platform.OS === 'web' ? ({ position: 'sticky', bottom: 0, zIndex: 5, borderTopWidth: HAIRLINE, borderTopColor: colors.divider } as object) : null,
      ]}>
      {canRun ? <Button label="Run" icon={Play} onPress={run} loading={runner.busy === 'run'} disabled={runner.busy !== null} variant="secondary" compact /> : null}
      {canRun ? <Button label={layout === 'tabs' ? 'Tests' : 'Run tests'} icon={FlaskConical} onPress={runTests} loading={runner.busy === 'test'} disabled={runner.busy !== null} variant="secondary" compact /> : null}
      <View style={{ flex: 1 }} />
      {isStudent ? <Button label="Submit" icon={Send} onPress={openSubmit} disabled={!canSubmit || runner.busy !== null} compact /> : null}
    </View>
  ) : null;

  const resultTabs = (
    <Tabs<Exclude<PaneTab, 'code'>>
      tabs={[
        { key: 'console', label: 'Console' },
        { key: 'tests', label: 'Tests' },
        { key: 'history', label: 'History' },
      ]}
      value={sideTab}
      onChange={(v) => {
        setSideTab(v);
        if (v !== 'tests') setHistoryRun(null);
      }}
    />
  );
  const resultPane = (h: number | undefined) => (
    <View style={[{ minWidth: 0 }, h ? { height: h } : { flex: 1 }]}>
      {resultTabs}
      <View style={{ flex: 1 }}>{paneBody(sideTab)}</View>
    </View>
  );

  return (
    <View style={{ gap: space.sm }} onLayout={(e: LayoutChangeEvent) => setCw(Math.round(e.nativeEvent.layout.width))}>
      {header}
      {banner}
      {notice ? (
        <Pressable2 text={notice} onDismiss={() => setNotice(null)} />
      ) : null}
      {cw === 0 ? null : layout === 'side' ? (
        <View style={{ flexDirection: 'row', gap: space.lg, height }}>
          <View style={{ flex: 1, minWidth: 480 }}>{editorPane}</View>
          <View style={{ width: sidePane }}>{resultPane(undefined)}</View>
        </View>
      ) : layout === 'under' ? (
        <View style={{ gap: space.md }}>
          <View style={{ height }}>{editorPane}</View>
          {resultPane(380)}
        </View>
      ) : (
        <View style={{ height: tab === 'code' ? height : undefined, gap: space.sm }}>
          <Tabs<PaneTab>
            tabs={[
              { key: 'code', label: 'Code' },
              { key: 'console', label: 'Console' },
              { key: 'tests', label: 'Tests' },
              { key: 'history', label: 'History' },
            ]}
            value={tab}
            onChange={(v) => {
              setTab(v);
              if (v !== 'code') setSideTab(v);
              if (v !== 'tests') setHistoryRun(null);
            }}
          />
          {editorPane}
          {tab !== 'code' ? <View style={{ height }}>{paneBody(tab)}</View> : null}
        </View>
      )}
      {pasteNote}
      {actions}

      <Sheet visible={sheet === 'lang'} onClose={() => setSheet(null)} title="Language">
        {options.map((o) => (
          <SheetAction key={o.id} label={o.label} subtitle={o.version} selected={o.id === language} onPress={() => switchLanguage(o.id)} />
        ))}
      </Sheet>

      <Sheet visible={sheet === 'settings'} onClose={() => setSheet(null)} title="Editor settings">
        <View style={{ gap: space.lg, paddingBottom: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Type size={16} color={colors.text2} strokeWidth={1.5} />
            <Text weight="medium" style={{ flex: 1 }}>Font size</Text>
            <IconButton icon={Minus} label="Smaller text" onPress={() => changeFont(-1)} disabled={fontSize <= 11} />
            <Text weight="medium" style={{ minWidth: 28 }} align="center">{fontSize}</Text>
            <IconButton icon={Plus} label="Larger text" onPress={() => changeFont(1)} disabled={fontSize >= 24} />
          </View>
          <View style={{ gap: 4 }}>
            <Text weight="medium">Shortcuts</Text>
            <Text variant="meta" color="muted">Ctrl or Cmd + Enter: run. Ctrl or Cmd + Shift + Enter: run tests. Ctrl or Cmd + S: save. Esc then Tab: move focus out of the editor.</Text>
          </View>
          <View style={{ gap: 4 }}>
            <Text weight="medium">Pasting</Text>
            <Text variant="meta" color="muted">{policy.block ? 'Pasting from outside the editor is turned off for this assignment. Attempts are recorded and your professor can see them. Copying and pasting inside your own code works.' : 'Pasting is allowed for this assignment.'}</Text>
          </View>
          {canEdit ? <Button label="Reset to starter code" icon={RotateCcw} variant="danger" onPress={resetStarter} full /> : null}
        </View>
      </Sheet>

      <NameSheet visible={sheet === 'add'} title="Add a file" initial="" existing={fileNames} confirmLabel="Add file" onClose={() => setSheet(null)} onSubmit={addFile} />
      <NameSheet visible={sheet === 'rename'} title="Rename file" initial={renameTarget} existing={fileNames} renaming={renameTarget} confirmLabel="Rename" onClose={() => setSheet(null)} onSubmit={renameFile} />

      <SubmitSheet
        visible={sheet === 'submit'}
        onClose={closeSubmit}
        assignment={assignment}
        language={options.find((o) => o.id === language)?.label ?? language}
        fileCount={fileNames.length}
        bytes={submitBytes}
        lastTests={runner.test}
        busy={runner.busy === 'submit'}
        result={runner.submitted}
        problem={runner.problem?.message ?? null}
        onConfirm={doSubmit}
      />
    </View>
  );
}

function Pressable2({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.thumb, backgroundColor: colors.accentSoft }}>
      <Text variant="meta" color="text2" style={{ flex: 1 }}>
        {text}
      </Text>
      <Button label="Dismiss" variant="ghost" compact onPress={onDismiss} />
    </View>
  );
}

// ================================================================================================== submit sheet
function SubmitSheet({
  visible,
  onClose,
  assignment,
  language,
  fileCount,
  bytes,
  lastTests,
  busy,
  result,
  problem,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  assignment: AssignmentRow;
  language: string;
  fileCount: number;
  bytes: number;
  lastTests: { passed: number; total: number } | null;
  busy: boolean;
  result: ReturnType<typeof useCodeRunner>['submitted'];
  problem: string | null;
  onConfirm: () => void;
}) {
  const { colors } = useTheme();
  const showHidden = assignment.settings.show_hidden_results === true;
  if (result) {
    const tone = runStatusTone(result.status);
    return (
      <Sheet visible={visible} onClose={onClose} title="Submitted">
        <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: space.md, paddingBottom: space.md }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' }}>
            <Badge label={RUN_STATUS_LABEL[result.status]} tone={tone === 'ok' ? 'ok' : tone === 'warn' ? 'warn' : 'danger'} icon={Check} />
            <Text weight="medium">{result.passed}/{result.total} tests passed</Text>
          </View>
          {result.hidden_tests > 0 ? (
            <Text variant="meta" color="muted">
              {showHidden
                ? `${result.hidden_tests} hidden ${result.hidden_tests === 1 ? 'test' : 'tests'} also ran; their results are shown below.`
                : `${result.hidden_tests} hidden ${result.hidden_tests === 1 ? 'test' : 'tests'} also ran. Their results are shared by your professor when grades are published.`}
            </Text>
          ) : null}
          <TestsPanel results={result.results as TestResultView[]} status={result.status} compileOutput={result.compile_output} />
          <View style={{ backgroundColor: colors.surface2, borderRadius: radius.thumb, padding: space.md, gap: 4 }}>
            <Text variant="caption" weight="medium" color="muted">Receipt</Text>
            <Text selectable variant="meta" style={{ fontFamily: undefined }}>Version {result.submission.version} · {new Date(result.submission.submitted_at).toLocaleString()}{result.submission.is_late ? ' · late' : ''}</Text>
            <Text selectable size={12} color="text2">{result.submission.receipt_hash}</Text>
            {result.submission.auto_score !== null && result.submission.auto_score !== undefined ? <Text variant="meta">Automatic score: {result.submission.auto_score}</Text> : null}
          </View>
          <Button label="Done" onPress={onClose} full />
        </ScrollView>
      </Sheet>
    );
  }
  return (
    <Sheet visible={visible} onClose={() => !busy && onClose()} title="Submit your code?">
      <View style={{ gap: space.md, paddingBottom: space.md }}>
        <Text color="text2">
          We run all tests on exactly this code, including hidden ones, and then submit it. {assignment.allow_resubmit ? 'You can reopen it for editing before the deadline.' : 'You cannot change it afterwards.'}
        </Text>
        <View style={{ backgroundColor: colors.surface2, borderRadius: radius.thumb, padding: space.md, gap: 4 }}>
          <Text variant="meta">{language} · {fileCount} {fileCount === 1 ? 'file' : 'files'} · {(bytes / 1024).toFixed(1)} KB</Text>
          {lastTests ? <Text variant="meta" color="muted">Your last test run passed {lastTests.passed} of {lastTests.total} visible tests.</Text> : <Text variant="meta" color="muted">You have not run the visible tests yet. Press Run tests first if you want to check.</Text>}
          {assignment.hidden_test_count > 0 ? <Text variant="meta" color="muted">{assignment.hidden_test_count} hidden {assignment.hidden_test_count === 1 ? 'test' : 'tests'} will be checked.</Text> : null}
        </View>
        {problem ? <Note>{problem}</Note> : null}
        <Button label={busy ? 'Running all tests...' : 'Run all tests and submit'} icon={Send} onPress={onConfirm} loading={busy} disabled={busy} full />
        <Button label="Keep working" variant="ghost" onPress={onClose} disabled={busy} full />
      </View>
    </Sheet>
  );
}

export default CodeLabPanel;
void Clock;
void LANGS;

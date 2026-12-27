/**
 * `GuardedTextArea`: a typed-answer field for WRITTEN assignments that follows the assignment's paste policy.
 *
 * - Web: intercepts paste, drop, `beforeinput` paste/drop/yank, middle-click paste and context-menu paste on the
 *   underlying textarea (copying within the field itself is allowed through a private clipboard buffer).
 * - Native: the paste event is not exposed, so a change that adds more than 12 characters at once (and is not a short
 *   keyboard autocorrect replacement) is rejected and reverted.
 * Every rejected attempt and every typed character is reported to `useEditorTelemetry`, the same pipeline the code
 * editor uses. It deters and records; the server flags, the professor decides.
 */
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useLatest } from './use-latest';
import { Platform, TextInput, View } from 'react-native';

import { Field } from '@/components/ui/forms';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { fonts, radius } from '@/theme/tokens';

import { BurstDetector, decideTextChange, InternalClipboard, viaForInputType } from './editor-src/paste-guard';
import { PASTE_BLOCKED_NOTICE } from './paste-notice';
import type { EditorTelemetry } from './use-editor-telemetry';

export { useEditorTelemetry } from './use-editor-telemetry';
export type { EditorTelemetry } from './use-editor-telemetry';

export type GuardedTextAreaProps = {
  value: string;
  onChangeText: (text: string) => void;
  /** From `useEditorTelemetry(assignmentId, { getContent: () => ({ text: value }) })`; null disables logging. */
  telemetry: EditorTelemetry | null;
  /** `assignment.settings.paste_policy === 'block'` */
  blockPaste: boolean;
  label?: string;
  placeholder?: string;
  hint?: string;
  error?: string | null;
  minLines?: number;
  maxLength?: number;
  editable?: boolean;
  required?: boolean;
};

export function GuardedTextArea({ value, onChangeText, telemetry, blockPaste, label, placeholder, hint, error, minLines = 8, maxLength, editable = true, required }: GuardedTextAreaProps) {
  const { colors } = useTheme();
  const [focus, setFocus] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [, bump] = useState(0);
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const prev = useLatest(value);
  const clip = useRef(new InternalClipboard());
  const burst = useRef(new BurstDetector(40));
  const tel = useLatest(telemetry);
  const block = useLatest(blockPaste);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = () => {
    setNotice(PASTE_BLOCKED_NOTICE);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 7000);
  };
  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  }, []);

  // Web: DOM-level guards on the textarea element.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = ref.current as unknown as HTMLTextAreaElement | null;
    if (!el || typeof el.addEventListener !== 'function') return;
    const reject = (e: Event, chars: number) => {
      e.preventDefault();
      e.stopPropagation();
      tel.current?.recordBlocked(chars);
      showNotice();
    };
    const textOf = (dt: DataTransfer | null | undefined) => dt?.getData('text/plain') ?? null;
    let draggingOwn = false;
    const onPaste = (e: ClipboardEvent) => {
      if (!block.current) return;
      const text = textOf(e.clipboardData);
      if (text !== null && clip.current.matches(text)) return;
      reject(e, text === null ? 1 : text.length);
    };
    const onDrop = (e: DragEvent) => {
      if (!block.current || draggingOwn) return;
      const text = textOf(e.dataTransfer);
      if (text !== null && clip.current.matches(text)) return;
      reject(e, text === null ? 1 : text.length);
    };
    const onDragOver = (e: DragEvent) => {
      if (block.current && !draggingOwn) e.preventDefault();
    };
    const onBeforeInput = (e: InputEvent) => {
      if (!block.current || !viaForInputType(e.inputType)) return;
      const text = textOf(e.dataTransfer) ?? e.data ?? null;
      if (text !== null && clip.current.matches(text)) return;
      reject(e, text === null ? 1 : text.length);
    };
    const onCopy = () => {
      const s = el.selectionStart ?? 0;
      const t = el.selectionEnd ?? 0;
      if (t > s) clip.current.set(el.value.slice(s, t));
    };
    const onMouse = (e: MouseEvent) => {
      if (block.current && e.button === 1) {
        e.preventDefault();
        tel.current?.recordBlocked(1);
        showNotice();
      }
    };
    const onDragStart = () => (draggingOwn = true);
    const onDragEnd = () => (draggingOwn = false);
    el.addEventListener('paste', onPaste);
    el.addEventListener('drop', onDrop);
    el.addEventListener('dragover', onDragOver);
    el.addEventListener('beforeinput', onBeforeInput as EventListener);
    el.addEventListener('copy', onCopy);
    el.addEventListener('cut', onCopy);
    el.addEventListener('mousedown', onMouse);
    el.addEventListener('auxclick', onMouse);
    el.addEventListener('dragstart', onDragStart);
    el.addEventListener('dragend', onDragEnd);
    return () => {
      el.removeEventListener('paste', onPaste);
      el.removeEventListener('drop', onDrop);
      el.removeEventListener('dragover', onDragOver);
      el.removeEventListener('beforeinput', onBeforeInput as EventListener);
      el.removeEventListener('copy', onCopy);
      el.removeEventListener('cut', onCopy);
      el.removeEventListener('mousedown', onMouse);
      el.removeEventListener('auxclick', onMouse);
      el.removeEventListener('dragstart', onDragStart);
      el.removeEventListener('dragend', onDragEnd);
    };
  }, [block, tel]);

  const onChange = (next: string) => {
    const d = decideTextChange(prev.current, next, { block: block.current }, Platform.OS === 'web' ? clip.current : undefined);
    if (!d.allow) {
      tel.current?.recordBlocked(d.inserted);
      showNotice();
      // revert: re-render with the previous value and push it into the native input
      (ref.current as unknown as { setNativeProps?: (p: object) => void } | null)?.setNativeProps?.({ text: prev.current });
      bump((n) => n + 1);
      return;
    }
    if (d.inserted > 0) {
      tel.current?.recordTyped(d.inserted);
      const b = burst.current.push(d.inserted, Date.now());
      if (b !== null) tel.current?.recordBurst(b);
    }
    onChangeText(next);
  };

  return (
    <Field label={label} hint={hint} error={error} required={required}>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChange}
        multiline
        editable={editable}
        maxLength={maxLength}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        textAlignVertical="top"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        accessibilityLabel={label ?? placeholder ?? 'Answer'}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={[
          {
            minHeight: minLines * 22 + 24,
            paddingHorizontal: 14,
            paddingVertical: 12,
            borderRadius: radius.field,
            backgroundColor: colors.surface2,
            color: colors.text,
            fontFamily: fonts.regular,
            fontSize: 16,
            lineHeight: 22,
            borderWidth: 2,
            borderColor: error ? colors.danger : focus ? colors.accentInk : 'transparent',
            opacity: editable ? 1 : 0.6,
          },
          Platform.OS === 'web' ? ({ outlineStyle: 'none', resize: 'vertical' } as object) : null,
        ]}
      />
      {notice ? (
        <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ marginTop: 8, padding: 10, borderRadius: radius.thumb, backgroundColor: colors.accentSoft }}>
          <Text variant="meta" color="text2">
            {notice}
          </Text>
        </View>
      ) : null}
    </Field>
  );
}

export default GuardedTextArea;

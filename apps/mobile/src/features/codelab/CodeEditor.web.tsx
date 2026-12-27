import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';

import { EDITOR_HTML } from './editor-html.generated';
import { editorThemeFor } from './editor-theme';
import type { CodeEditorProps } from './editor-types';
import { HostChannel, type EditorBridge, type InitState } from './host-channel';

/**
 * Web editor: CodeMirror inside a sandboxed iframe (`srcDoc`, `sandbox="allow-scripts"`: opaque origin, no cookies,
 * no storage, no top navigation, no popups). Messages are accepted only from that iframe's window.
 */
export const CodeEditor = forwardRef<EditorBridge, CodeEditorProps>(function CodeEditor(props, ref) {
  const { colors, name } = useTheme();
  const frame = useRef<HTMLIFrameElement | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const theme = useMemo(() => editorThemeFor(colors, name), [colors, name]);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const channel = useMemo(() => {
    // The iframe has an opaque origin, so the target origin must be '*'; the window identity is what we trust.
    const post = (json: string) => frame.current?.contentWindow?.postMessage(json, '*');
    const getInit = (): InitState => {
      const p = latest.current;
      return {
        files: p.initialFiles,
        active: p.initialActive,
        mode: p.mode,
        readOnly: !!p.readOnly,
        policy: p.policy,
        fontSize: p.fontSize ?? 14,
        tabSize: p.tabSize ?? 4,
        theme: themeRef.current,
      };
    };
    return new HostChannel(post, getInit, {});
  }, []);

  channel.setHandlers({
    onReady: props.onReady,
    onChange: props.onChange,
    onBlocked: props.onBlocked,
    onTyped: props.onTyped,
    onBurst: props.onBurst,
    onShortcut: props.onShortcut,
    onError: props.onError,
  });

  useImperativeHandle(ref, () => channel, [channel]);

  // Layout effect: the listener must exist before the iframe document can post its first message.
  useLayoutEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      channel.receive(e.data);
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      channel.dispose();
    };
  }, [channel]);

  useEffect(() => channel.setLanguage(props.mode), [channel, props.mode]);
  useEffect(() => channel.setReadOnly(!!props.readOnly), [channel, props.readOnly]);
  useEffect(() => channel.setFontSize(props.fontSize ?? 14), [channel, props.fontSize]);
  useEffect(() => channel.setPolicy(props.policy), [channel, props.policy]);
  useEffect(() => channel.setTheme(theme), [channel, theme]);

  return (
    <View style={[{ flex: 1, backgroundColor: colors.surface }, props.style]} testID={props.testID}>
      <iframe
        ref={frame}
        title="Code editor"
        srcDoc={EDITOR_HTML}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        allow=""
        style={{ border: 0, width: '100%', height: '100%', display: 'block', background: colors.surface }}
      />
    </View>
  );
});

export default CodeEditor;

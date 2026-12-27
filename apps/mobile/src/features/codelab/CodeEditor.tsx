import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';

import { useTheme } from '@/theme/theme-provider';

import { EDITOR_HTML } from './editor-html.generated';
import { editorThemeFor } from './editor-theme';
import type { CodeEditorProps } from './editor-types';
import { HostChannel, type EditorBridge, type InitState } from './host-channel';

// react-native-webview's class typings do not resolve as a JSX element under the React 19 types.
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<RNWebView> }>;

/** Native editor: CodeMirror inside a locked-down WebView (no network, no navigation, no storage). */
export const CodeEditor = forwardRef<EditorBridge, CodeEditorProps>(function CodeEditor(props, ref) {
  const { colors, name } = useTheme();
  const wv = useRef<RNWebView>(null);
  const [nonce, setNonce] = useState(0);
  const latest = useRef(props);
  latest.current = props;
  const theme = useMemo(() => editorThemeFor(colors, name), [colors, name]);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const channel = useMemo(() => {
    const post = (json: string) => wv.current?.injectJavaScript(`window.__turninRecv(${JSON.stringify(json)});true;`);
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
    // a new channel (token) per WebView document
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);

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
  useEffect(() => () => channel.dispose(), [channel]);

  useEffect(() => channel.setLanguage(props.mode), [channel, props.mode]);
  useEffect(() => channel.setReadOnly(!!props.readOnly), [channel, props.readOnly]);
  useEffect(() => channel.setFontSize(props.fontSize ?? 14), [channel, props.fontSize]);
  useEffect(() => channel.setPolicy(props.policy), [channel, props.policy]);
  useEffect(() => channel.setTheme(theme), [channel, theme]);

  const onMessage = useCallback((e: WebViewMessageEvent) => channel.receive(e.nativeEvent.data), [channel]);

  return (
    <View style={[{ flex: 1, backgroundColor: colors.surface }, props.style]} testID={props.testID}>
      <WebView
        key={nonce}
        ref={wv}
        source={{ html: EDITOR_HTML }}
        originWhitelist={['about:*', 'data:*']}
        onShouldStartLoadWithRequest={(r: { url: string }) => r.url === 'about:blank' || r.url.startsWith('data:') || r.url === 'about:srcdoc'}
        onMessage={onMessage}
        onContentProcessDidTerminate={() => setNonce((n) => n + 1)}
        onRenderProcessGone={() => setNonce((n) => n + 1)}
        javaScriptEnabled
        domStorageEnabled={false}
        cacheEnabled={false}
        incognito
        setSupportMultipleWindows={false}
        allowFileAccess={false}
        allowsLinkPreview={false}
        allowsInlineMediaPlayback={false}
        mediaPlaybackRequiresUserAction
        hideKeyboardAccessoryView
        keyboardDisplayRequiresUserAction={false}
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        bounces={false}
        overScrollMode="never"
        textZoom={100}
        scalesPageToFit={false}
        webviewDebuggingEnabled={false}
        style={{ flex: 1, backgroundColor: colors.surface }}
        containerStyle={{ backgroundColor: colors.surface }}
        accessibilityLabel="Code editor"
      />
    </View>
  );
});

export default CodeEditor;

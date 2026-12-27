import type { StyleProp, ViewStyle } from 'react-native';

import type { BlockVia, EditorPolicy, Files, ShortcutKey } from './editor-src/protocol';

export type CodeEditorProps = {
  /** Files shown first. Later changes go through the `EditorBridge` ref (the editor owns the text while mounted). */
  initialFiles: Files;
  initialActive: string;
  /** CodeMirror mode (`languages.editor_mode`): python, cpp, java, ... */
  mode: string;
  readOnly?: boolean;
  policy: EditorPolicy;
  fontSize?: number;
  tabSize?: number;
  onReady?: () => void;
  onChange?: (name: string, content: string) => void;
  onBlocked?: (chars: number, via: BlockVia) => void;
  onTyped?: (n: number) => void;
  onBurst?: (n: number) => void;
  onShortcut?: (key: ShortcutKey) => void;
  onError?: (message: string) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

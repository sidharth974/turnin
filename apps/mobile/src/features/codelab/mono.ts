import { Platform } from 'react-native';

/** Monospace face for console output, diffs and code listings outside the editor. */
export const MONO: string = Platform.select({ ios: 'Menlo', android: 'monospace', default: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Roboto Mono', monospace" }) as string;

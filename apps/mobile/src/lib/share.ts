import { Platform, Share } from 'react-native';

/** Copy text to the clipboard on web; open the system share sheet on native (no clipboard module is installed). Returns how it was handled. */
export async function copyOrShare(text: string): Promise<'copied' | 'shared' | 'failed'> {
  if (Platform.OS === 'web') {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  try {
    await Share.share({ message: text });
    return 'shared';
  } catch {
    return 'failed';
  }
}

/** Download a text file on web (Blob + anchor) or share it on native via a temp file. */
export async function saveTextFile(filename: string, content: string, mime = 'text/csv'): Promise<'downloaded' | 'shared' | 'failed'> {
  if (Platform.OS === 'web') {
    try {
      const blob = new Blob([`\uFEFF${content}`], { type: `${mime};charset=utf-8` });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      return 'downloaded';
    } catch {
      return 'failed';
    }
  }
  try {
    const FS = await import('expo-file-system');
    const Sharing = await import('expo-sharing');
    const file = new FS.File(FS.Paths.cache, filename);
    if (file.exists) file.delete();
    file.create();
    file.write(content);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: filename });
      return 'shared';
    }
    await Share.share({ message: content });
    return 'shared';
  } catch {
    return 'failed';
  }
}

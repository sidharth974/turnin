import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import type { PickedFile } from '@/lib/api/core';

const EXT_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  zip: 'application/zip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  py: 'text/x-python',
  java: 'text/x-java-source',
  c: 'text/x-csrc',
  cpp: 'text/x-c++src',
  js: 'text/javascript',
  ts: 'text/typescript',
  ipynb: 'application/x-ipynb+json',
};

export const fileExtension = (name: string): string => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');
export const guessMime = (name: string, fallback = 'application/octet-stream') => EXT_MIME[fileExtension(name)] ?? fallback;

/** Does `name` pass an `allowed_ext` list (empty / undefined = anything)? Compared case-insensitively, dot optional. */
export function isAllowedExt(name: string, allowed?: string[] | null): boolean {
  if (!allowed || allowed.length === 0) return true;
  const ext = fileExtension(name);
  return allowed.some((a) => a.replace(/^\./, '').toLowerCase() === ext);
}

export type UploaderLimits = { allowedExt?: string[] | null; maxFiles?: number; maxBytes?: number };

/** Pure validation used by `useAttachmentUploader` (and tests): returns an error message or null. */
export function validatePick(file: Pick<PickedFile, 'name' | 'size'>, currentCount: number, limits: UploaderLimits): string | null {
  if (limits.maxFiles != null && currentCount >= limits.maxFiles) return `You can attach at most ${limits.maxFiles} file${limits.maxFiles === 1 ? '' : 's'}.`;
  if (!isAllowedExt(file.name, limits.allowedExt)) return `${file.name}: that file type is not allowed here (${(limits.allowedExt ?? []).join(', ')}).`;
  if (limits.maxBytes != null && file.size > limits.maxBytes) return `${file.name} is larger than ${Math.round(limits.maxBytes / 1_048_576)} MB.`;
  return null;
}

type PickOpts = { multiple?: boolean; /** MIME types or extensions-with-dot are not both supported: pass MIME types. */ types?: string[] };

/** Document picker -> `PickedFile[]` (empty when cancelled). Works on web (File) and native (uri). */
export async function pickDocuments(opts: PickOpts = {}): Promise<PickedFile[]> {
  const res = await DocumentPicker.getDocumentAsync({ multiple: opts.multiple ?? true, copyToCacheDirectory: true, type: opts.types?.length ? opts.types : '*/*' });
  if (res.canceled) return [];
  return res.assets.map((a) => ({
    name: a.name,
    mime: a.mimeType || guessMime(a.name),
    size: a.size ?? a.file?.size ?? 0,
    uri: a.uri,
    blob: Platform.OS === 'web' ? (a.file as Blob | undefined) : undefined,
  }));
}

/** Photo library (or camera) -> `PickedFile[]`. */
export async function pickImages(opts: { multiple?: boolean; camera?: boolean } = {}): Promise<PickedFile[]> {
  const launch = opts.camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const res = await launch({ mediaTypes: ['images'], allowsMultipleSelection: !opts.camera && (opts.multiple ?? true), quality: 0.85 });
  if (res.canceled) return [];
  return res.assets.map((a, i) => {
    const name = a.fileName ?? `photo-${Date.now()}-${i}.${a.mimeType?.split('/')[1] ?? 'jpg'}`;
    return {
      name,
      mime: a.mimeType ?? guessMime(name, 'image/jpeg'),
      size: a.fileSize ?? 0,
      uri: a.uri,
      blob: Platform.OS === 'web' ? ((a as { file?: Blob }).file ?? undefined) : undefined,
    };
  });
}

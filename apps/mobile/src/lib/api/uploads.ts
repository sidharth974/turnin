import { useCallback, useEffect, useRef, useState } from 'react';

import { uploadAttachment, type PickedFile, type UploadScope } from '@/lib/api/core';
import { errorMessage } from '@/lib/errors';
import { validatePick, type UploaderLimits } from '@/lib/files';

export type UploadItem = {
  /** Local key (stable while the item exists). */
  key: string;
  name: string;
  size: number;
  mime: string;
  status: 'uploading' | 'ready' | 'error';
  /** 0..1 while uploading. */
  progress: number;
  /** Server attachment id once `ready`: pass these as `p_attachment_ids`. */
  attachmentId?: string;
  error?: string;
};

/**
 * Manages a list of attachments being uploaded through `uploadAttachment` (slot -> upload with progress -> finalize).
 * `add(files)` validates against limits and starts uploads in parallel; `ids` are the `ready` attachment ids.
 * Pair with `<FilePickerRow items={items} onPick={add} onRemove={remove} />`.
 */
export function useAttachmentUploader(args: { scope: UploadScope; ref: string | undefined; limits?: UploaderLimits; initial?: UploadItem[] }) {
  const { scope, ref, limits = {} } = args;
  const [items, setItems] = useState<UploadItem[]>(args.initial ?? []);
  const controllers = useRef(new Map<string, AbortController>());
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  const allowedKey = JSON.stringify(limits.allowedExt ?? null);

  const patch = (key: string, p: Partial<UploadItem>) => setItems((cur) => cur.map((i) => (i.key === key ? { ...i, ...p } : i)));

  /** Returns validation messages for rejected files (show them in a toast). */
  const add = useCallback(
    (files: PickedFile[]): string[] => {
      const problems: string[] = [];
      if (!ref) return ['Nothing to attach to yet.'];
      let count = itemsRef.current.filter((i) => i.status !== 'error').length;
      for (const f of files) {
        const bad = validatePick(f, count, limits);
        if (bad) {
          problems.push(bad);
          continue;
        }
        count++;
        const key = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const ctl = new AbortController();
        controllers.current.set(key, ctl);
        setItems((cur) => [...cur, { key, name: f.name, size: f.size, mime: f.mime, status: 'uploading', progress: 0 }]);
        uploadAttachment({ scope, ref, file: f, signal: ctl.signal, onProgress: (p) => patch(key, { progress: p }) })
          .then((attachmentId) => patch(key, { status: 'ready', progress: 1, attachmentId }))
          .catch((e) => patch(key, { status: 'error', error: errorMessage(e) }))
          .finally(() => controllers.current.delete(key));
      }
      return problems;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope, ref, limits.maxFiles, limits.maxBytes, allowedKey],
  );

  const remove = useCallback((key: string) => {
    controllers.current.get(key)?.abort();
    setItems((cur) => cur.filter((i) => i.key !== key));
  }, []);

  const reset = useCallback((next: UploadItem[] = []) => setItems(next), []);

  return {
    items,
    add,
    remove,
    reset,
    ids: items.filter((i) => i.status === 'ready' && i.attachmentId).map((i) => i.attachmentId as string),
    busy: items.some((i) => i.status === 'uploading'),
    hasError: items.some((i) => i.status === 'error'),
  };
}

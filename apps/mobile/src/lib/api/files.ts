import { useQuery } from '@tanstack/react-query';
import { Linking, Platform } from 'react-native';

import { signedUrl } from '@/lib/api/core';
import { keys } from '@/lib/query';

/** Attachment shape inside `attachments` jsonb arrays on views. */
export type AttachmentRef = { id: string; name: string; mime: string; size: number; bucket: string; path: string };

/** Signed URL for an attachment, cached for 4 minutes (URLs live 5). */
export function useAttachmentUrl(a: Pick<AttachmentRef, 'bucket' | 'path'> | null | undefined) {
  return useQuery({
    queryKey: keys.attachmentUrl(a?.bucket ?? '', a?.path ?? ''),
    enabled: !!a,
    staleTime: 240_000,
    queryFn: () => signedUrl(a!.bucket, a!.path),
  });
}

/** Open an attachment in the browser / external viewer (fresh signed URL each time). */
export async function openAttachment(a: Pick<AttachmentRef, 'bucket' | 'path'>): Promise<void> {
  const url = await signedUrl(a.bucket, a.path);
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
  else await Linking.openURL(url);
}

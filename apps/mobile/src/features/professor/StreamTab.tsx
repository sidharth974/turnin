import { Megaphone, MoreHorizontal, Pencil, Pin, PinOff, Plus, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { DateTimeField } from '@/components/ui/datetime-field';
import { FilePickerRow } from '@/components/ui/file-picker-row';
import { Segmented, TextArea, TextField } from '@/components/ui/forms';
import { Button, IconButton, Switch } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { PostCard } from '@/features/coursework/PostCard';
import { useCreatePost, useDeletePost, usePosts, useUpdatePost, type PostKind, type PostRow } from '@/lib/api/posts';
import { useAttachmentUploader, type UploadItem } from '@/lib/api/uploads';
import { errorMessage } from '@/lib/errors';
import { useToast } from '@/providers/toast-provider';

/** Professor stream: create, edit, pin and delete announcements, notes and class schedule entries. */
export function StreamTab({ courseId, archived }: { courseId: string; archived: boolean }) {
  const q = usePosts(courseId);
  const del = useDeletePost();
  const upd = useUpdatePost();
  const toast = useToast();
  const [compose, setCompose] = useState<{ post: PostRow | null } | null>(null);
  const [menu, setMenu] = useState<PostRow | null>(null);
  const remove = async (p: PostRow) => {
    setMenu(null);
    if (!(await confirm('Delete this post?', 'Students will no longer see it.', { confirmLabel: 'Delete', destructive: true }))) return;
    try {
      await del.mutateAsync({ course_id: courseId, post_id: p.id });
      toast.success('Post deleted');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const pin = async (p: PostRow) => {
    setMenu(null);
    try {
      await upd.mutateAsync({ course_id: courseId, post_id: p.id, patch: { pinned: !p.pinned } });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <View style={{ gap: 12 }}>
      {!archived ? <Button label="New post" icon={Plus} onPress={() => setCompose({ post: null })} /> : null}
      <QueryBoundary q={q} skeleton={<SkeletonRows />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={Megaphone} title="Nothing posted yet" message="Share an announcement, upload lecture notes, or schedule a class. Students see it instantly." />}>
        {(rows) => (
          <View style={{ gap: 12 }}>
            {rows.map((p) => (
              <PostCard key={p.id} post={p} actions={<IconButton icon={MoreHorizontal} label={`Options for ${p.title}`} onPress={() => setMenu(p)} />} />
            ))}
          </View>
        )}
      </QueryBoundary>
      <Sheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.title}>
        {menu ? (
          <>
            <SheetAction label="Edit" icon={Pencil} onPress={() => { setCompose({ post: menu }); setMenu(null); }} />
            <SheetAction label={menu.pinned ? 'Unpin' : 'Pin to top'} icon={menu.pinned ? PinOff : Pin} onPress={() => void pin(menu)} />
            <SheetAction label="Delete" icon={Trash2} danger onPress={() => void remove(menu)} />
          </>
        ) : null}
      </Sheet>
      <PostComposer visible={!!compose} onClose={() => setCompose(null)} courseId={courseId} post={compose?.post ?? null} />
    </View>
  );
}

function PostComposer({ visible, onClose, courseId, post }: { visible: boolean; onClose: () => void; courseId: string; post: PostRow | null }) {
  const toast = useToast();
  const create = useCreatePost();
  const update = useUpdatePost();
  const up = useAttachmentUploader({ scope: 'post', ref: courseId, limits: { maxFiles: 10, maxBytes: 50 * 1_048_576 } });
  const [kind, setKind] = useState<PostKind>('announcement');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [starts, setStarts] = useState<string | null>(null);
  const [ends, setEnds] = useState<string | null>(null);
  const [location, setLocation] = useState('');
  const [link, setLink] = useState('');
  const [pinned, setPinned] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const reset = up.reset;
  useEffect(() => {
    if (!visible) return;
    /* eslint-disable react-hooks/set-state-in-effect */
    setKind(post?.kind ?? 'announcement');
    setTitle(post?.title ?? '');
    setBody(post?.body ?? '');
    setStarts(post?.starts_at ?? null);
    setEnds(post?.ends_at ?? null);
    setLocation(post?.location ?? '');
    setLink(post?.link ?? '');
    setPinned(post?.pinned ?? false);
    setErr(null);
    /* eslint-enable react-hooks/set-state-in-effect */
    reset((post?.attachments ?? []).map((a): UploadItem => ({ key: a.id, name: a.name, size: a.size, mime: a.mime, status: 'ready', progress: 1, attachmentId: a.id })));
  }, [visible, post, reset]);
  const valid = title.trim().length > 0 && (kind !== 'schedule' || !!starts) && !up.busy;
  const save = async () => {
    setErr(null);
    const common = { title: title.trim(), body, starts_at: kind === 'schedule' ? starts : null, ends_at: kind === 'schedule' ? ends : null, location: location.trim() || null, link: link.trim() || null, pinned };
    try {
      if (post) await update.mutateAsync({ course_id: courseId, post_id: post.id, patch: { ...common, attachment_ids: up.ids } });
      else await create.mutateAsync({ course_id: courseId, kind, ...common, attachmentIds: up.ids });
      toast.success(post ? 'Post updated' : 'Posted');
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={post ? 'Edit post' : 'New post'}>
      <View style={{ gap: 12, padding: 10 }}>
        {!post ? <Segmented accessibilityLabel="Post type" options={[{ value: 'announcement', label: 'Announcement' }, { value: 'note', label: 'Note' }, { value: 'schedule', label: 'Schedule' }]} value={kind} onChange={setKind} /> : null}
        <TextField label="Title" value={title} onChangeText={setTitle} maxLength={200} required />
        <TextArea label="Details" value={body} onChangeText={setBody} minLines={4} hint="Supports **bold**, *italic*, lists, `code` and links." />
        {kind === 'schedule' ? (
          <>
            <DateTimeField label="Starts" value={starts} onChange={setStarts} />
            <DateTimeField label="Ends (optional)" value={ends} onChange={setEnds} clearable />
            <TextField label="Location or room" value={location} onChangeText={setLocation} />
          </>
        ) : null}
        <TextField label="Link (optional)" value={link} onChangeText={setLink} autoCapitalize="none" keyboardType="url" placeholder="https://" />
        <FilePickerRow label="Attachments" items={up.items} onPick={up.add} onRemove={up.remove} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text size={15}>Pin to the top</Text>
          <Switch value={pinned} onValueChange={setPinned} accessibilityLabel="Pin to the top" />
        </View>
        {err ? (
          <Text variant="meta" color="danger" accessibilityRole="alert">
            {err}
          </Text>
        ) : null}
        <Button label={post ? 'Save' : 'Post'} onPress={save} loading={create.isPending || update.isPending} disabled={!valid} full />
      </View>
    </Sheet>
  );
}

import { Copy, FileUp, KeyRound, MessageSquareShare, Pencil, RefreshCw, Trash2, Upload, UserPlus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Platform, View } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { Segmented, SearchField, TextArea, TextField } from '@/components/ui/forms';
import { Row, Section } from '@/components/ui/layout';
import { Button, Card, IconButton } from '@/components/ui/primitives';
import { QuietText } from '@/features/coursework/QuietStatus';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useAddRosterStudent, useImportRoster, useRemoveRosterStudent, useRoster, useUpdateRosterEntry, type RosterImportResult } from '@/lib/api/roster';
import { useCoursePatch, useRotateJoinCode, type CourseFull } from '@/lib/api/posts';
import { errorMessage } from '@/lib/errors';
import { pickDocuments } from '@/lib/files';
import { plural } from '@/lib/format';
import { MAX_ROSTER_ROWS, normalizeEmail, normalizePhone, parseRosterCsv } from '@/lib/roster';
import { copyOrShare } from '@/lib/share';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

export type RosterLine = { id: string; course_id: string; roll_no: string | null; full_name: string; email: string | null; phone: string | null; status: 'invited' | 'joined' | 'removed'; user_id: string | null; added_at: string; joined_at: string | null };

const LABEL = { invited: 'Invited', joined: 'Joined', removed: 'Removed' } as const;

export function inviteMessage(course: Pick<CourseFull, 'code' | 'title'>, r: Pick<RosterLine, 'full_name' | 'email' | 'phone'>): string {
  const how = [r.email, r.phone].filter(Boolean).join(' or ');
  return `Hi ${r.full_name.split(' ')[0]}, you have been added to ${course.code} ${course.title} on Turnin. Sign in with ${how} and you'll be added automatically.`;
}

/** The genuine-students policy: only people on this roster can be in the course. */
export function RosterTab({ course }: { course: CourseFull }) {
  const toast = useToast();
  const { colors } = useTheme();
  const q = useRoster(course.id);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'invited' | 'joined'>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [edit, setEdit] = useState<RosterLine | null>(null);
  const [actions, setActions] = useState<RosterLine | null>(null);
  const patch = useCoursePatch();
  const rotate = useRotateJoinCode();
  const remove = useRemoveRosterStudent();

  const rows = useMemo(() => {
    const all = ((q.data ?? []) as RosterLine[]).filter((r) => r.status !== 'removed');
    const t = search.trim().toLowerCase();
    return all.filter((r) => (filter === 'all' || r.status === filter) && (!t || [r.full_name, r.roll_no, r.email, r.phone].some((v) => (v ?? '').toLowerCase().includes(t))));
  }, [q.data, search, filter]);
  const all = ((q.data ?? []) as RosterLine[]).filter((r) => r.status !== 'removed');
  const joined = all.filter((r) => r.status === 'joined').length;

  const setMode = async (m: 'roster' | 'code') => {
    try {
      await patch.mutateAsync({ id: course.id, patch: { enrollment_mode: m } });
      toast.success(m === 'roster' ? 'Roster only' : 'Join code enabled');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const doRemove = async (r: RosterLine) => {
    setActions(null);
    if (!(await confirm(`Remove ${r.full_name}?`, 'They lose access to this course. You can add them again later.', { confirmLabel: 'Remove', destructive: true }))) return;
    try {
      await remove.mutateAsync({ course_id: course.id, roster_id: r.id });
      toast.success('Removed from the roster');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const copyInvite = async (r: RosterLine) => {
    setActions(null);
    const res = await copyOrShare(inviteMessage(course, r));
    if (res === 'copied') toast.success('Invite message copied');
  };

  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 12 }}>
        <Text size={15} weight="medium">
          Genuine students only
        </Text>
        <Text variant="meta" color="muted">
          {course.enrollment_mode === 'roster' ? 'Only students on this roster can join. They are added automatically when they sign in with the verified email or phone number you list.' : 'Students on the roster are added automatically, and anyone with the join code can also join.'}
        </Text>
        <View style={{ maxWidth: 360 }}><Segmented accessibilityLabel="Enrollment mode" options={[{ value: 'roster', label: 'Roster only' }, { value: 'code', label: 'Roster + code' }]} value={course.enrollment_mode} onChange={(m) => void setMode(m)} /></View>
        {course.enrollment_mode === 'code' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface2, borderRadius: radius.field, paddingLeft: 14 }}>
            <KeyRound size={16} color={colors.muted} strokeWidth={1.5} />
            <Text size={20} weight="medium" selectable style={{ flex: 1, letterSpacing: 4 }} accessibilityLabel={`Join code ${course.join_code ?? ''}`}>
              {course.join_code ?? '------'}
            </Text>
            <IconButton icon={Copy} label="Copy join code" onPress={() => course.join_code && void copyOrShare(course.join_code).then((r) => r === 'copied' && toast.success('Code copied'))} />
            <IconButton
              icon={RefreshCw}
              label="Generate a new join code"
              onPress={async () => {
                if (!(await confirm('Rotate the join code?', 'The old code stops working immediately.', { confirmLabel: 'Rotate' }))) return;
                try {
                  await rotate.mutateAsync(course.id);
                  toast.success('New code generated');
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
            />
          </View>
        ) : null}
      </Card>

      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Button label="Add student" icon={UserPlus} onPress={() => setAddOpen(true)} />
        <Button label="Import list" icon={Upload} variant="secondary" onPress={() => setImportOpen(true)} />
      </View>
      <Text variant="meta" color="muted">
        {plural(all.length, 'student')} on the roster · {joined} joined · {all.length - joined} waiting to sign in
      </Text>
      {all.length > 6 ? <SearchField value={search} onChangeText={setSearch} placeholder="Search name, roll no, email or phone" /> : null}
      {all.length > 0 ? (
        <View style={{ maxWidth: 360 }}>
          <Segmented accessibilityLabel="Status filter" options={[{ value: 'all', label: 'All' }, { value: 'invited', label: 'Invited' }, { value: 'joined', label: 'Joined' }]} value={filter} onChange={setFilter} />
        </View>
      ) : null}

      <QueryBoundary q={q} skeleton={<SkeletonRows />} isEmpty={() => all.length === 0} empty={<EmptyState title="Your roster is empty" message="Add students one by one, or paste a list from Excel (roll number, name, email and/or phone). Each student is added the moment they sign in." action={<Button label="Import a list" icon={Upload} onPress={() => setImportOpen(true)} />} />}>
        {() =>
          rows.length === 0 ? (
            <EmptyState compact title="No matches" message="Try another search or filter." />
          ) : (
            <Section>
              {rows.map((r) => (
                <Row key={r.id} title={r.full_name} secondary={[r.roll_no, r.email, r.phone].filter(Boolean).join(' · ')} trailing={<QuietText label={LABEL[r.status]} tone={r.status === 'invited' ? 'warn' : 'muted'} />} onPress={() => setActions(r)} />
              ))}
            </Section>
          )
        }
      </QueryBoundary>

      <Sheet visible={!!actions} onClose={() => setActions(null)} title={actions?.full_name}>
        {actions ? (
          <>
            <SheetAction label="Edit details" icon={Pencil} onPress={() => { setEdit(actions); setActions(null); }} />
            <SheetAction label="Copy invite message" icon={MessageSquareShare} subtitle="Sign in with your email or phone and you'll be added automatically" onPress={() => void copyInvite(actions)} />
            <SheetAction label="Remove from roster" icon={Trash2} danger onPress={() => void doRemove(actions)} />
          </>
        ) : null}
      </Sheet>
      <StudentFormSheet visible={addOpen || !!edit} onClose={() => { setAddOpen(false); setEdit(null); }} course={course} entry={edit} />
      <ImportSheet visible={importOpen} onClose={() => setImportOpen(false)} course={course} />
    </View>
  );
}

function StudentFormSheet({ visible, onClose, course, entry }: { visible: boolean; onClose: () => void; course: CourseFull; entry: RosterLine | null }) {
  const toast = useToast();
  const add = useAddRosterStudent();
  const upd = useUpdateRosterEntry();
  const [roll, setRoll] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [seed, setSeed] = useState<string | null>(null);
  const key = visible ? (entry?.id ?? 'new') : null;
  if (key !== seed) {
    setSeed(key);
    if (visible) {
      setRoll(entry?.roll_no ?? '');
      setName(entry?.full_name ?? '');
      setEmail(entry?.email ?? '');
      setPhone(entry?.phone ?? '');
    }
  }
  const e = email.trim() ? normalizeEmail(email) : null;
  const p = phone.trim() ? normalizePhone(phone) : null;
  const emailErr = email.trim() && !e ? 'That email does not look right.' : null;
  const phoneErr = phone.trim() && !p ? 'Use a valid number. Add the country code if it is not +91.' : null;
  const contactErr = !email.trim() && !phone.trim() ? 'Add an email or a phone number so the student can be matched.' : null;
  const valid = !!name.trim() && !!roll.trim() && !emailErr && !phoneErr && !contactErr;
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setErr(null);
    try {
      if (entry) await upd.mutateAsync({ course_id: course.id, roster_id: entry.id, patch: { roll_no: roll.trim(), full_name: name.trim(), email: e, phone: p } });
      else await add.mutateAsync({ course_id: course.id, roll_no: roll.trim(), full_name: name, email: e, phone: p });
      toast.success(entry ? 'Student updated' : `${name.trim()} added`);
      onClose();
    } catch (x) {
      setErr(errorMessage(x));
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={entry ? 'Edit student' : 'Add a student'}>
      <View style={{ gap: 12, padding: 10 }}>
        <TextField label="Roll number" value={roll} onChangeText={setRoll} required maxLength={40} autoCapitalize="characters" />
        <TextField label="Full name" value={name} onChangeText={setName} required maxLength={120} autoCapitalize="words" />
        <TextField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} error={emailErr} hint="Use the email the student signs in with." />
        <TextField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={phoneErr} hint={p ? `Saved as ${p}` : 'Optional if you add an email. 10-digit numbers are treated as +91.'} />
        {contactErr && (roll || name) ? (
          <Text variant="caption" color="muted">
            {contactErr}
          </Text>
        ) : null}
        {err ? (
          <Text variant="meta" color="danger" accessibilityRole="alert">
            {err}
          </Text>
        ) : null}
        <Button label={entry ? 'Save' : 'Add to roster'} onPress={save} loading={add.isPending || upd.isPending} disabled={!valid} full />
      </View>
    </Sheet>
  );
}

async function readFileText(f: { uri?: string; blob?: Blob }): Promise<string> {
  if (f.blob && typeof f.blob.text === 'function') return f.blob.text();
  if (f.uri) return (await fetch(f.uri)).text();
  return '';
}

function ImportSheet({ visible, onClose, course }: { visible: boolean; onClose: () => void; course: CourseFull }) {
  const toast = useToast();
  const { colors } = useTheme();
  const imp = useImportRoster();
  const [text, setText] = useState('');
  const [result, setResult] = useState<RosterImportResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const parsed = useMemo(() => (text.trim() ? parseRosterCsv(text, { requireRoll: true }) : null), [text]);
  const close = () => {
    setText('');
    setResult(null);
    setErr(null);
    onClose();
  };
  const pick = async () => {
    try {
      const files = await pickDocuments({ multiple: false, types: ['text/csv', 'text/comma-separated-values', 'text/plain', 'text/tab-separated-values', 'application/vnd.ms-excel'] });
      if (files[0]) setText(await readFileText(files[0]));
    } catch {
      toast.error('Could not read that file. Export your sheet as CSV and try again.');
    }
  };
  const run = async () => {
    if (!parsed || parsed.rows.length === 0) return;
    setErr(null);
    try {
      const r = await imp.mutateAsync({ course_id: course.id, rows: parsed.rows });
      setResult(r);
      toast.success(`${r.added} added, ${r.updated} updated`);
    } catch (e) {
      setErr(errorMessage(e));
    }
  };
  return (
    <Sheet visible={visible} onClose={close} title="Import students">
      <View style={{ gap: 12, padding: 10 }}>
        {result ? (
          <>
            <View style={{ backgroundColor: colors.surface2, borderRadius: radius.field, padding: 14, gap: 4 }}>
              <Text size={15} weight="medium">
                Import finished
              </Text>
              <Text variant="meta" color="text2">
                {result.added} added · {result.updated} updated · {result.skipped} skipped
              </Text>
              {result.errors.slice(0, 8).map((x, i) => (
                <Text key={i} variant="caption" color="danger">
                  Row {x.row}: {x.reason}
                </Text>
              ))}
            </View>
            <Text variant="caption" color="muted">
              Students already registered were added to the course immediately. The rest join when they first sign in.
            </Text>
            <Button label="Done" onPress={close} full />
          </>
        ) : (
          <>
            <Text variant="meta" color="muted">
              Paste rows from Excel or a CSV: roll number, name, email and/or phone (up to {MAX_ROSTER_ROWS}). A header row is detected automatically.
            </Text>
            <TextArea value={text} onChangeText={setText} minLines={5} placeholder={'Roll no\tName\tEmail\tPhone\n21CS001\tAsha Rao\tasha@college.edu\t98765 43210'} accessibilityLabel="Roster rows" autoCapitalize="none" autoCorrect={false} />
            <Button label="Choose a CSV file" icon={FileUp} variant="secondary" onPress={pick} />
            {parsed ? (
              <View style={{ gap: 8 }}>
                <Text size={14} weight="medium">
                  {parsed.rows.length} ready{parsed.errors.length ? ` · ${parsed.errors.length} with problems` : ''}
                </Text>
                <View style={{ backgroundColor: colors.surface2, borderRadius: radius.field, overflow: 'hidden' }}>
                  {parsed.rows.slice(0, 40).map((r) => (
                    <View key={r.line} style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 6 }}>
                      <Text size={12.5} color="muted" style={{ width: 70 }} numberOfLines={1}>
                        {r.roll_no}
                      </Text>
                      <Text size={12.5} weight="medium" style={{ flex: 1 }} numberOfLines={1}>
                        {r.full_name}
                      </Text>
                      <Text size={12.5} color="muted" style={{ flex: 1.2 }} numberOfLines={1}>
                        {r.email ?? r.phone}
                      </Text>
                    </View>
                  ))}
                  {parsed.rows.length > 40 ? (
                    <Text variant="caption" color="muted" style={{ padding: 10 }}>
                      and {parsed.rows.length - 40} more
                    </Text>
                  ) : null}
                </View>
                {parsed.errors.length > 0 ? (
                  <View style={{ gap: 4 }} accessibilityRole="alert">
                    <Text size={13} weight="medium" color="danger">
                      Fix these rows or they will be skipped
                    </Text>
                    {parsed.errors.slice(0, 12).map((x) => (
                      <Text key={x.line} variant="caption" color="danger">
                        Line {x.line}: {x.reason}
                      </Text>
                    ))}
                    {parsed.errors.length > 12 ? (
                      <Text variant="caption" color="muted">
                        and {parsed.errors.length - 12} more
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}
            {err ? (
              <Text variant="meta" color="danger" accessibilityRole="alert">
                {err}
              </Text>
            ) : null}
            <Button label={parsed && parsed.rows.length ? `Import ${plural(parsed.rows.length, 'student')}` : 'Import'} onPress={run} loading={imp.isPending} disabled={!parsed || parsed.rows.length === 0} full />
            {Platform.OS === 'web' ? (
              <Text variant="caption" color="muted">
                Tip: select the cells in Excel, copy, and paste them above.
              </Text>
            ) : null}
          </>
        )}
      </View>
    </Sheet>
  );
}

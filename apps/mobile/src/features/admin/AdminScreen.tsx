import { Building2, Check, Plus, Settings2, UserCheck, X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '@/components/ui/feedback';
import { TextField } from '@/components/ui/forms';
import { Row, ScreenScaffold, Section, useBreakpoint } from '@/components/ui/layout';
import { Badge, Button, Card, IconButton, Switch } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { configToText, parseConfigInput, SAFE_CONFIG_KEYS, useAddFacultyEmail, useAdminOverview, useAppConfig, useDecideFaculty, useInstitutions, usePendingFaculty, useSetConfig, useUpsertInstitution, type InstitutionRow } from '@/lib/api/admin';
import { errorMessage } from '@/lib/errors';
import { compactNumber, relativeTime } from '@/lib/format';
import { useToast } from '@/providers/toast-provider';

function Count({ label, value }: { label: string; value: number | undefined }) {
  return (
    <View style={{ flexGrow: 1, flexBasis: 110, gap: 2 }} accessible accessibilityLabel={`${label}: ${value ?? 0}`}>
      <Text size={26} weight="bold">
        {compactNumber(value ?? 0)}
      </Text>
      <Text variant="caption" color="muted">
        {label}
      </Text>
    </View>
  );
}

/** Owner console: faculty approvals, institutions, overview and safe app settings. */
export function AdminScreen() {
  const toast = useToast();
  const { isWide } = useBreakpoint();
  const ov = useAdminOverview();
  const pending = usePendingFaculty();
  const inst = useInstitutions();
  const cfg = useAppConfig();
  const decide = useDecideFaculty();
  const [instEdit, setInstEdit] = useState<InstitutionRow | 'new' | null>(null);
  const [cfgEdit, setCfgEdit] = useState<{ key: string; value: unknown } | null>(null);

  const doDecide = async (id: string, name: string, approve: boolean) => {
    if (!approve && !(await confirm(`Decline ${name}?`, 'They will not get professor access.', { confirmLabel: 'Decline', destructive: true }))) return;
    try {
      await decide.mutateAsync({ user_id: id, approve });
      toast.success(approve ? `${name} approved` : `${name} declined`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const refresh = () => {
    void ov.refetch();
    void pending.refetch();
    void inst.refetch();
    void cfg.refetch();
  };
  const safe = (cfg.data ?? []).filter((c) => (SAFE_CONFIG_KEYS as readonly string[]).includes(c.key));
  return (
    <ScreenScaffold title="Admin" subtitle="Owner console" back width="wide" onRefresh={refresh} refreshing={ov.isRefetching}>
      {ov.isLoading ? (
        <Skeleton height={80} />
      ) : ov.isError ? (
        <ErrorState error={ov.error} onRetry={() => void ov.refetch()} />
      ) : (
        <Card variant="feature" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
          <Count label="Users" value={ov.data?.users} />
          <Count label="Students" value={ov.data?.students} />
          <Count label="Professors" value={ov.data?.professors} />
          <Count label="Courses" value={ov.data?.courses} />
          <Count label="Submissions" value={ov.data?.submissions} />
          <Count label="Open reports" value={ov.data?.open_reports} />
        </Card>
      )}
      <View style={{ flexDirection: isWide ? 'row' : 'column', gap: isWide ? 40 : 24, alignItems: 'flex-start' }}>
        <View style={{ flex: isWide ? 1 : undefined, width: '100%', gap: 24 }}>
          <Section title={`Faculty awaiting approval${pending.data ? ` · ${pending.data.length}` : ''}`}>
            {pending.isLoading ? <SkeletonRows count={2} /> : pending.isError ? <ErrorState error={pending.error} onRetry={() => void pending.refetch()} /> : (pending.data ?? []).length === 0 ? (
              <EmptyState compact icon={UserCheck} title="No pending requests" message="New professors appear here until you approve them." />
            ) : (
              (pending.data ?? []).map((p) => (
                <Row
                  key={p.user_id}
                  avatar={{ name: p.full_name }}
                  title={p.full_name}
                  secondary={`${p.email ?? 'no email'} · ${p.institution_name ?? 'unknown institution'} · ${relativeTime(p.created_at)}`}
                  trailing={
                    <View style={{ flexDirection: 'row' }}>
                      <IconButton icon={X} label={`Decline ${p.full_name}`} onPress={() => void doDecide(p.user_id, p.full_name, false)} disabled={decide.isPending} />
                      <IconButton icon={Check} label={`Approve ${p.full_name}`} onPress={() => void doDecide(p.user_id, p.full_name, true)} disabled={decide.isPending} />
                    </View>
                  }
                />
              ))
            )}
          </Section>
          <Section title="Institutions" action={{ label: 'Add', onPress: () => setInstEdit('new') }}>
            {inst.isLoading ? <SkeletonRows count={2} /> : inst.isError ? <ErrorState error={inst.error} message="Institutions could not be loaded. The admin institutions view must be installed on the database." onRetry={() => void inst.refetch()} /> : (inst.data ?? []).length === 0 ? (
              <EmptyState compact icon={Building2} title="No institutions" message="Add your college and its email domains so students and professors can sign up." action={<Button label="Add institution" icon={Plus} variant="secondary" onPress={() => setInstEdit('new')} />} />
            ) : (
              (inst.data ?? []).map((i) => <Row key={i.id} icon={Building2} title={i.name} secondary={i.domains.join(', ') || 'no domains'} trailing={i.auto_approve_faculty ? <Badge label="Auto-approve" tone="ok" /> : undefined} onPress={() => setInstEdit(i)} />)
            )}
          </Section>
        </View>
        <View style={{ flex: isWide ? 1 : undefined, width: '100%' }}>
          <Section title="App settings" footer="Only safe keys can be edited here. Secrets and rate limits are managed in the database.">
            {cfg.isLoading ? <SkeletonRows count={3} /> : cfg.isError ? <ErrorState error={cfg.error} message="Settings could not be loaded. The admin config view must be installed on the database." onRetry={() => void cfg.refetch()} /> : safe.length === 0 ? (
              <EmptyState compact icon={Settings2} title="No editable settings" />
            ) : (
              safe.map((c) => <Row key={c.key} title={c.key} value={configToText(c.value)} onPress={() => setCfgEdit({ key: c.key, value: c.value })} />)
            )}
          </Section>
        </View>
      </View>
      <InstitutionSheet target={instEdit} onClose={() => setInstEdit(null)} />
      <ConfigSheet target={cfgEdit} onClose={() => setCfgEdit(null)} />
    </ScreenScaffold>
  );
}

function InstitutionSheet({ target, onClose }: { target: InstitutionRow | 'new' | null; onClose: () => void }) {
  const toast = useToast();
  const upsert = useUpsertInstitution();
  const addEmail = useAddFacultyEmail();
  const existing = target && target !== 'new' ? target : null;
  const [name, setName] = useState('');
  const [domains, setDomains] = useState('');
  const [auto, setAuto] = useState(false);
  const [email, setEmail] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [seed, setSeed] = useState<string | null>(null);
  const key = target ? (existing?.id ?? 'new') : null;
  if (key !== seed) {
    setSeed(key);
    if (target) {
      setName(existing?.name ?? '');
      setDomains(existing?.domains.join(', ') ?? '');
      setAuto(existing?.auto_approve_faculty ?? false);
      setEmail('');
      setErr(null);
    }
  }
  const list = domains.split(/[\s,;]+/).map((d) => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean);
  const save = async () => {
    setErr(null);
    try {
      await upsert.mutateAsync({ id: existing?.id ?? null, name: name.trim(), domains: list, auto_approve: auto });
      toast.success('Institution saved');
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
    }
  };
  const allow = async () => {
    if (!existing || !email.trim()) return;
    try {
      await addEmail.mutateAsync({ institution_id: existing.id, email });
      toast.success(`${email.trim()} can now be approved automatically`);
      setEmail('');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Sheet visible={!!target} onClose={onClose} title={existing ? 'Edit institution' : 'Add institution'}>
      <View style={{ gap: 12, padding: 10 }}>
        <TextField label="Name" value={name} onChangeText={setName} required maxLength={160} />
        <TextField label="Email domains" value={domains} onChangeText={setDomains} autoCapitalize="none" autoCorrect={false} placeholder="college.edu, mail.college.edu" hint="People with these domains are recognised as members." />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text size={15} style={{ flex: 1 }}>
            Approve professors automatically
          </Text>
          <Switch value={auto} onValueChange={setAuto} accessibilityLabel="Approve professors automatically" />
        </View>
        {err ? (
          <Text variant="meta" color="danger" accessibilityRole="alert">
            {err}
          </Text>
        ) : null}
        <Button label="Save" onPress={save} loading={upsert.isPending} disabled={name.trim().length < 2 || list.length === 0} full />
        {existing ? (
          <View style={{ gap: 8, paddingTop: 8 }}>
            <TextField label="Pre-approve a professor email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" onSubmitEditing={allow} />
            <Button label="Add to allowlist" variant="secondary" onPress={allow} loading={addEmail.isPending} disabled={!email.includes('@')} full />
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

function ConfigSheet({ target, onClose }: { target: { key: string; value: unknown } | null; onClose: () => void }) {
  const toast = useToast();
  const set = useSetConfig();
  const [text, setText] = useState('');
  const [seed, setSeed] = useState<string | null>(null);
  if ((target?.key ?? null) !== seed) {
    setSeed(target?.key ?? null);
    if (target) setText(configToText(target.value));
  }
  const save = async () => {
    if (!target) return;
    try {
      await set.mutateAsync({ key: target.key, value: parseConfigInput(text) });
      toast.success('Setting saved');
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Sheet visible={!!target} onClose={onClose} title={target?.key}>
      <View style={{ gap: 12, padding: 10 }}>
        <TextField label="Value" value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} hint="Numbers, true/false and JSON are understood." onSubmitEditing={save} />
        <Button label="Save" onPress={save} loading={set.isPending} disabled={text.trim() === ''} full />
      </View>
    </Sheet>
  );
}

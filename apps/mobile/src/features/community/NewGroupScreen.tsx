import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Segmented, TextArea, TextField } from '@/components/ui/forms';
import { ScreenScaffold } from '@/components/ui/layout';
import { Button, Chip } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { TransparencyNote } from '@/features/community/CommunityParts';
import { useCreateGroup } from '@/lib/api/community';
import { errorMessage } from '@/lib/errors';
import { RULES_MIN, validateGroup } from '@/lib/modlog';
import { useSubmitShortcut } from '@/lib/use-submit-shortcut';
import { useToast } from '@/providers/toast-provider';

const TOPICS = ['Web', 'Mobile', 'Algorithms', 'Data and AI', 'Systems', 'Security', 'Open source', 'Career'];
const RULES_TEMPLATE = '1. Use your real name and be respectful.\n2. Stay on topic: share what helps others learn.\n3. No cheating: do not share answers to graded assignments.\n4. Credit sources and respect licences.';

/** `/group/new`: name, topic, description, REQUIRED rules and visibility. The creator becomes the owner and a moderator. */
export function NewGroupScreen() {
  const router = useRouter();
  const toast = useToast();
  const create = useCreateGroup();
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [tried, setTried] = useState(false);
  const errors = useMemo(() => validateGroup({ name, topic, description, rules }), [name, topic, description, rules]);

  const submit = async () => {
    setTried(true);
    if (Object.keys(errors).length > 0) return;
    try {
      const id = await create.mutateAsync({ name, topic, description, rules, visibility });
      toast.success('Group created');
      router.replace({ pathname: '/group/[id]', params: { id } });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  useSubmitShortcut(name.length > 0, () => void submit());

  return (
    <ScreenScaffold title="Start a group" back width="reading" footer={<Button label="Create group" full loading={create.isPending} onPress={() => void submit()} />}>
      <TransparencyNote compact />
      <TextField label="Name" required value={name} onChangeText={setName} placeholder="Rust study circle" maxLength={60} error={tried ? errors.name : null} />
      <View style={{ gap: 8 }}>
        <TextField label="Topic" required value={topic} onChangeText={setTopic} placeholder="Systems" maxLength={40} error={tried ? errors.topic : null} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TOPICS.map((t) => (
            <Chip key={t} label={t} selected={topic === t} onPress={() => setTopic(t)} />
          ))}
        </View>
      </View>
      <TextArea label="What is it for?" required minLines={3} value={description} onChangeText={setDescription} maxLength={500} placeholder="Weekly problem-solving, project help, reading papers together..." error={tried ? errors.description : null} />
      <TextArea
        label="Rules"
        required
        minLines={6}
        value={rules}
        onChangeText={setRules}
        maxLength={3000}
        placeholder="What is allowed, what is not, and how moderators decide."
        error={tried ? errors.rules : null}
        hint={`Required (at least ${RULES_MIN} characters). Members read these before joining, and they are always one tap away on the group page.`}
      />
      {rules.trim().length === 0 ? <Button label="Use a starter set of rules" variant="secondary" compact onPress={() => setRules(RULES_TEMPLATE)} /> : null}
      <View style={{ gap: 8 }}>
        <Text size={13} weight="semibold" color="text2">
          Visibility
        </Text>
        <Segmented value={visibility} onChange={setVisibility} accessibilityLabel="Visibility" options={[{ value: 'public', label: 'Open to institution' }, { value: 'private', label: 'Private' }]} />
        <Text variant="caption" color="muted">
          {visibility === 'public' ? 'Anyone at your institution can find the group, read it and join. Its moderation log is public inside the institution.' : 'Only members can read the group. Everyone still uses their real name, and members can read the moderation log.'}
        </Text>
      </View>
    </ScreenScaffold>
  );
}

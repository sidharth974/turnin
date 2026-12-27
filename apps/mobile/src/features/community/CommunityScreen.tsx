import { useRouter } from 'expo-router';
import { MessagesSquare, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView } from 'react-native';

import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback';
import { SearchField, Segmented } from '@/components/ui/forms';
import { ScreenScaffold, Section } from '@/components/ui/layout';
import { Button, Chip, IconButton } from '@/components/ui/primitives';
import { FadeRise } from '@/components/ui/motion';
import { GroupListItem, TransparencyNote } from '@/features/community/CommunityParts';
import { useGroups } from '@/lib/api/community';

/** Community tab (students and professors): directory of tech groups with search and topic chips, plus "My groups". */
export function CommunityScreen() {
  const router = useRouter();
  const q = useGroups();
  const [tab, setTab] = useState<'discover' | 'mine'>('discover');
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<string | null>(null);

  const groups = useMemo(() => q.data ?? [], [q.data]);
  const topics = useMemo(() => Array.from(new Set(groups.map((g) => g.topic?.trim()).filter((t): t is string => !!t))).sort((a, b) => a.localeCompare(b)), [groups]);
  const list = useMemo(() => {
    const s = query.trim().toLowerCase();
    return groups.filter((g) => (tab === 'mine' ? !!g.my_role : true) && (!topic || g.topic === topic) && (!s || `${g.name} ${g.topic ?? ''} ${g.description}`.toLowerCase().includes(s)));
  }, [groups, tab, topic, query]);

  const open = (id: string) => router.push({ pathname: '/group/[id]', params: { id } });
  const create = <Button label="Start a group" icon={Plus} onPress={() => router.push('/group/new')} />;

  let body;
  if (q.isLoading) body = <SkeletonRows count={5} />;
  else if (q.isError && !q.data) body = <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  else if (groups.length === 0) body = <EmptyState icon={MessagesSquare} title="No groups yet" message="Start the first group for your institution: a topic, a few rules, and a place to share." action={create} />;
  else if (list.length === 0) {
    body = <EmptyState compact icon={MessagesSquare} title={tab === 'mine' ? 'You have not joined a group' : 'No groups match'} message={tab === 'mine' ? 'Browse the directory and join one that fits.' : 'Try another search or topic, or start your own group.'} action={tab === 'mine' ? <Button label="Browse groups" variant="secondary" onPress={() => setTab('discover')} /> : create} />;
  } else {
    body = (
      <FadeRise>
        <Section>
          {list.map((g) => (
            <GroupListItem key={g.id} g={g} onPress={() => open(g.id)} />
          ))}
        </Section>
      </FadeRise>
    );
  }

  return (
    <ScreenScaffold title="Community" tabRoot width="reading" onRefresh={() => void q.refetch()} refreshing={q.isRefetching && !q.isLoading} right={<IconButton icon={Plus} label="Start a group" onPress={() => router.push('/group/new')} />}>
      <TransparencyNote compact />
      <Segmented value={tab} onChange={setTab} accessibilityLabel="Groups" options={[{ value: 'discover', label: 'Discover' }, { value: 'mine', label: 'My groups' }]} />
      <SearchField value={query} onChangeText={setQuery} placeholder="Search groups" />
      {topics.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityLabel="Topics">
          <Chip label="All topics" selected={topic === null} onPress={() => setTopic(null)} />
          {topics.map((t) => (
            <Chip key={t} label={t} selected={topic === t} onPress={() => setTopic(topic === t ? null : t)} />
          ))}
        </ScrollView>
      ) : null}
      {body}
    </ScreenScaffold>
  );
}

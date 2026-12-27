import { useQuery } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { MessageCircleQuestion, Plus } from 'lucide-react-native';
import { useState } from 'react';

import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { Row, Section } from '@/components/ui/layout';
import { Badge, Button } from '@/components/ui/primitives';
import { AskDoubtSheet } from '@/features/coursework/AskDoubtSheet';
import { readRows, view } from '@/lib/api/core';
import { relativeTime } from '@/lib/format';

type DoubtLine = { id: string; title: string; status: 'open' | 'answered' | 'resolved'; author_name: string; is_mine: boolean; reply_count: number; created_at: string; visibility: string };

/** Doubts of a course (entry point; the thread itself lives in the doubts area at /doubt/:id). */
export function CourseDoubtsTab({ courseId, canAsk }: { courseId: string; canAsk: boolean }) {
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  const q = useQuery({ queryKey: ['doubts', 'course', courseId], queryFn: () => readRows<DoubtLine>(view('v_doubts').eq('course_id', courseId).order('created_at', { ascending: false }).limit(100)) });
  return (
    <>
      {canAsk ? <Button label="Ask a doubt" icon={Plus} variant="secondary" onPress={() => setAsk(true)} /> : null}
      <QueryBoundary q={q} skeleton={<SkeletonRows />} isEmpty={(d) => d.length === 0} empty={<EmptyState icon={MessageCircleQuestion} title="No doubts yet" message={canAsk ? 'Stuck on something? Ask your professor, privately or to the whole class.' : 'Doubts students raise will appear here.'} />}>
        {(rows) => (
          <Section>
            {rows.map((d) => (
              <Row
                key={d.id}
                title={d.title}
                secondary={`${d.is_mine ? 'You' : d.author_name} · ${relativeTime(d.created_at)} · ${d.reply_count} repl${d.reply_count === 1 ? 'y' : 'ies'}${d.visibility === 'private' ? ' · private' : ''}`}
                trailing={<Badge label={d.status === 'open' ? 'Open' : d.status === 'answered' ? 'Answered' : 'Resolved'} tone={d.status === 'open' ? 'warn' : 'ok'} />}
                onPress={() => router.push({ pathname: '/doubt/[id]', params: { id: d.id } } as Href)}
              />
            ))}
          </Section>
        )}
      </QueryBoundary>
      <AskDoubtSheet visible={ask} onClose={() => setAsk(false)} courseId={courseId} />
    </>
  );
}

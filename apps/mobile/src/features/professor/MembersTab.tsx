import { Shield, UserMinus } from 'lucide-react-native';
import { useState } from 'react';

import { confirm } from '@/components/ui/dialog';
import { EmptyState, QueryBoundary, SkeletonRows } from '@/components/ui/feedback';
import { Row, Section } from '@/components/ui/layout';
import { Badge } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { useMembers, useRemoveMember, useSetMemberRole, type MemberRow } from '@/lib/api/posts';
import { errorMessage } from '@/lib/errors';
import { useToast } from '@/providers/toast-provider';

/** Joined people. Promote a student to teaching assistant (can grade) or remove them. */
export function MembersTab({ courseId }: { courseId: string }) {
  const q = useMembers(courseId);
  const toast = useToast();
  const remove = useRemoveMember();
  const role = useSetMemberRole();
  const [sel, setSel] = useState<MemberRow | null>(null);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setSel(null);
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <>
      <QueryBoundary q={q} skeleton={<SkeletonRows />} isEmpty={(d) => d.length === 0} empty={<EmptyState title="No members yet" message="Students appear here once they sign in with a roster email or phone." />}>
        {(rows) => (
          <Section>
            {rows.map((m) => (
              <Row key={m.user_id} avatar={{ name: m.full_name, code: m.avatar_code }} title={m.full_name} secondary={[m.roll_no, m.role === 'professor' ? 'Professor' : m.role === 'ta' ? 'Teaching assistant' : 'Student'].filter(Boolean).join(' · ')} trailing={m.role === 'ta' ? <Badge label="TA" tone="accent" /> : undefined} onPress={m.role === 'professor' ? undefined : () => setSel(m)} />
            ))}
          </Section>
        )}
      </QueryBoundary>
      <Sheet visible={!!sel} onClose={() => setSel(null)} title={sel?.full_name}>
        {sel ? (
          <>
            <SheetAction label={sel.role === 'ta' ? 'Make a regular student' : 'Make teaching assistant'} subtitle="TAs can grade submissions" icon={Shield} onPress={() => void run(() => role.mutateAsync({ course_id: courseId, user_id: sel.user_id, role: sel.role === 'ta' ? 'student' : 'ta' }), 'Role updated')} />
            <SheetAction
              label="Remove from course"
              icon={UserMinus}
              danger
              onPress={async () => {
                const m = sel;
                setSel(null);
                if (await confirm(`Remove ${m.full_name}?`, 'They lose access. To keep them out, also remove them from the roster.', { confirmLabel: 'Remove', destructive: true })) await run(() => remove.mutateAsync({ course_id: courseId, user_id: m.user_id }), 'Removed');
              }}
            />
          </>
        ) : null}
      </Sheet>
    </>
  );
}

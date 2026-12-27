import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckCheck, CircleCheck, CircleHelp, RotateCcw, ThumbsUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AttachmentList } from '@/components/attachment-list';
import { EmptyState, ErrorState, SkeletonRows, Skeleton } from '@/components/ui/feedback';
import { FadeRise } from '@/components/ui/motion';
import { Markdownish } from '@/components/ui/markdownish';
import { Avatar } from '@/components/ui/avatar';
import { ScreenScaffold } from '@/components/ui/layout';
import { Badge, Button, Card, IconButton } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { DoubtStatusBadge, SlaBadge, VisibilityBadge } from '@/features/doubts/DoubtParts';
import { ReplyComposer } from '@/features/doubts/ReplyComposer';
import { useDoubt, useDoubtReplies, useMarkAnswer, useMarkHelpful, useSetDoubtStatus, type DoubtReplyRow } from '@/lib/api/doubts';
import { useCourse } from '@/lib/api/courses';
import { DOUBT_STATUS_LABEL, slaInfo, type DoubtStatus } from '@/lib/doubts';
import { errorMessage } from '@/lib/errors';
import { dateTimeLabel, plural, relativeTime } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { useProfile } from '@/providers/profile-provider';
import { useToast } from '@/providers/toast-provider';
import { useTheme } from '@/theme/theme-provider';
import { radius, TOUCH, withAlpha } from '@/theme/tokens';

function ReplyCard({ reply, mine, onHelpful, index, onToggleAnswer }: { reply: DoubtReplyRow; mine: boolean; onHelpful: (on: boolean) => void; index: number; onToggleAnswer?: (on: boolean) => void }) {
  const { colors } = useTheme();
  const now = useNow(60_000);
  const staffAuthor = reply.author_role === 'professor' || reply.author_role === 'ta';
  const roleLabel = reply.author_role === 'professor' ? 'Professor' : reply.author_role === 'ta' ? 'TA' : null;
  return (
    <FadeRise index={index}>
      <View
        accessibilityLabel={`${reply.is_answer ? 'Answer. ' : ''}Reply by ${reply.author_name}`}
        style={{ gap: 10, padding: 14, borderRadius: radius.card, backgroundColor: reply.is_answer ? withAlpha(colors.ok, 0.1) : colors.surface, borderWidth: reply.is_answer ? 1.5 : 0, borderColor: reply.is_answer ? withAlpha(colors.ok, 0.6) : 'transparent' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar name={reply.author_name} size={32} />
          <View style={{ flex: 1 }}>
            <Text size={14} weight="semibold" numberOfLines={1}>
              {mine ? 'You' : reply.author_name}
            </Text>
            <Text variant="caption" color="muted">
              {relativeTime(reply.created_at, now)}
            </Text>
          </View>
          {reply.is_answer ? <Badge label="Answer" tone="ok" icon={CheckCheck} /> : roleLabel ? <Badge label={roleLabel} tone={staffAuthor ? 'accent' : 'neutral'} /> : null}
        </View>
        <Markdownish text={reply.body} />
        <AttachmentList items={reply.attachments} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={mine ? `${plural(reply.helpful_count, 'person')} found this helpful` : reply.i_marked_helpful ? 'Remove helpful mark' : 'Mark as helpful'}
            accessibilityState={{ selected: reply.i_marked_helpful, disabled: mine }}
            disabled={mine}
            onPress={() => onHelpful(!reply.i_marked_helpful)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TOUCH, paddingHorizontal: 12, marginLeft: -12, borderRadius: radius.pill, backgroundColor: pressed ? colors.surface2 : 'transparent' })}>
            <ThumbsUp size={17} color={reply.i_marked_helpful ? colors.accentInk : colors.muted} fill={reply.i_marked_helpful ? withAlpha(colors.accentInk, 0.2) : 'none'} strokeWidth={1.9} />
            <Text size={13} weight={reply.i_marked_helpful ? 'semibold' : 'regular'} color={reply.i_marked_helpful ? 'accentInk' : 'muted'}>
              {reply.helpful_count > 0 ? `${reply.helpful_count} helpful` : mine ? 'No helpful marks yet' : 'Helpful'}
            </Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          {onToggleAnswer ? <Button label={reply.is_answer ? 'Unmark answer' : 'Mark as answer'} icon={CheckCheck} variant={reply.is_answer ? 'ghost' : 'secondary'} compact onPress={() => onToggleAnswer(!reply.is_answer)} /> : null}
        </View>
      </View>
    </FadeRise>
  );
}

/** `/doubt/[id]`: the question, SLA, replies with "answer" and "helpful", status changes and the reply composer. */
export function DoubtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { me } = useProfile();
  const q = useDoubt(id);
  const replies = useDoubtReplies(id);
  const course = useCourse(q.data?.course_id);
  const setStatus = useSetDoubtStatus(id);
  const helpful = useMarkHelpful(id);
  const markAnswer = useMarkAnswer(id);
  const [statusSheet, setStatusSheet] = useState(false);
  const now = useNow();
  const staff = !!me && me.role !== 'student';
  const d = q.data;

  const refresh = () => {
    void q.refetch();
    void replies.refetch();
  };

  const change = async (s: DoubtStatus) => {
    setStatusSheet(false);
    try {
      await setStatus.mutateAsync(s);
      toast.success(s === 'resolved' ? 'Marked as resolved' : s === 'open' ? 'Reopened' : 'Marked as answered');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (q.isLoading) {
    return (
      <ScreenScaffold title="Doubt" back width="reading">
        <Skeleton height={28} width="70%" />
        <SkeletonRows count={3} />
      </ScreenScaffold>
    );
  }
  if (q.isError && !d) {
    return (
      <ScreenScaffold title="Doubt" back width="reading">
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </ScreenScaffold>
    );
  }
  if (!d) {
    return (
      <ScreenScaffold title="Doubt" back width="reading">
        <EmptyState icon={CircleHelp} title="Doubt not found" message="It may have been removed, or it is private to someone else." action={<Button label="All doubts" variant="secondary" onPress={() => router.replace('/doubts')} />} />
      </ScreenScaffold>
    );
  }

  const canChangeStatus = staff || d.is_mine;
  const sla = slaInfo(d, now);
  const closed = d.status === 'resolved';
  const options: DoubtStatus[] = staff ? ['open', 'answered', 'resolved'] : ['open', 'resolved'];

  return (
    <ScreenScaffold
      title="Doubt"
      subtitle={course.data ? `${course.data.code} · ${course.data.title}` : undefined}
      back
      width="reading"
      onRefresh={refresh}
      refreshing={(q.isRefetching || replies.isRefetching) && !q.isLoading}
      right={canChangeStatus ? <IconButton icon={CircleCheck} label="Change status" onPress={() => setStatusSheet(true)} /> : undefined}
      footer={
        closed ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text variant="meta" color="muted" style={{ flex: 1 }}>
              This doubt is resolved. Reopen it to reply.
            </Text>
            {canChangeStatus ? <Button label="Reopen" icon={RotateCcw} variant="secondary" loading={setStatus.isPending} onPress={() => void change('open')} /> : null}
          </View>
        ) : (
          <ReplyComposer doubtId={d.id} courseId={d.course_id} staff={staff} defaultAnswer={staff && d.status === 'open'} placeholder={staff ? 'Write your answer' : 'Add a reply'} />
        )
      }>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <DoubtStatusBadge status={d.status} />
          <VisibilityBadge visibility={d.visibility} />
          {staff ? <SlaBadge doubt={d} /> : sla.state === 'ok' || sla.state === 'soon' ? <SlaBadge doubt={d} /> : null}
        </View>
        <Text variant="section" accessibilityRole="header">
          {d.title}
        </Text>
        {d.question_ref ? (
          <Text size={13} weight="semibold" color="accentInk">
            About: {d.question_ref}
          </Text>
        ) : null}
        <Markdownish text={d.body} />
        <AttachmentList items={d.attachments} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar name={d.author_name} size={28} />
          <Text variant="caption" color="muted" style={{ flex: 1 }}>
            {d.is_mine ? 'You' : d.author_name} · {dateTimeLabel(d.created_at)}
          </Text>
        </View>
        {d.is_mine && d.visibility === 'public' ? (
          <Text variant="caption" color="muted">
            Your professor always sees who asked, even when your name is hidden from classmates.
          </Text>
        ) : null}
      </Card>

      <View style={{ gap: 12 }}>
        <Text size={12} weight="semibold" color="muted" accessibilityRole="header" style={{ letterSpacing: 0.9, textTransform: 'uppercase', paddingHorizontal: 4 }}>
          {plural(replies.data?.length ?? d.reply_count, 'reply', 'replies')}
        </Text>
        {replies.isLoading ? (
          <SkeletonRows count={2} />
        ) : replies.isError && !replies.data ? (
          <ErrorState error={replies.error} onRetry={() => void replies.refetch()} />
        ) : (replies.data?.length ?? 0) === 0 ? (
          <EmptyState compact icon={CircleHelp} title="No replies yet" message={staff ? 'Be the first to answer.' : d.visibility === 'public' ? 'Your professor or a classmate will reply here.' : 'Your professor will reply here.'} />
        ) : (
          replies.data!.map((r, i) => (
            <ReplyCard
              key={r.id}
              reply={r}
              index={i}
              mine={r.author_id === me?.id}
              onToggleAnswer={staff ? (on) => markAnswer.mutate({ replyId: r.id, on }, { onError: (e) => toast.error(errorMessage(e)) }) : undefined}
              onHelpful={(on) => helpful.mutate({ replyId: r.id, on }, { onError: (e) => toast.error(errorMessage(e)) })}
            />
          ))
        )}
      </View>

      <Sheet visible={statusSheet} onClose={() => setStatusSheet(false)} title="Doubt status">
        {options.map((s) => (
          <SheetAction
            key={s}
            label={DOUBT_STATUS_LABEL[s]}
            subtitle={s === 'open' ? 'Still needs an answer' : s === 'answered' ? 'A reply answers the question' : 'No more help needed'}
            selected={d.status === s}
            onPress={() => (d.status === s ? setStatusSheet(false) : void change(s))}
          />
        ))}
      </Sheet>
    </ScreenScaffold>
  );
}

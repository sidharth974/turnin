import { Ban, ShieldCheck, ShieldOff, TriangleAlert, Undo2 } from 'lucide-react-native';
import { useState } from 'react';

import { Sheet, SheetAction } from '@/components/ui/sheet';
import { ReasonSheet } from '@/features/community/CommunityParts';
import { useModerateMember, type GroupMemberRow } from '@/lib/api/community';
import { errorMessage } from '@/lib/errors';
import { allowedMemberActions, MEMBER_ACTION_COPY, type GroupRole, type MemberAction } from '@/lib/modlog';
import { useToast } from '@/providers/toast-provider';

const ICON = { warn: TriangleAlert, ban: Ban, unban: Undo2, promote: ShieldCheck, demote: ShieldOff };

/** Sheet of the actions a moderator may take on a member, then the mandatory-reason sheet. Rendered once per screen. */
export function MemberActionSheets({ groupId, viewerRole, target, banned, onClose }: { groupId: string; viewerRole: GroupRole | null; target: GroupMemberRow | null; banned: boolean; onClose: () => void }) {
  const toast = useToast();
  const mod = useModerateMember();
  const [action, setAction] = useState<MemberAction | null>(null);
  const actions = target ? allowedMemberActions(viewerRole, target.role, banned) : [];
  const copy = action ? MEMBER_ACTION_COPY[action] : null;
  return (
    <>
      <Sheet visible={!!target && !action} onClose={onClose} title={target?.full_name}>
        {actions.length === 0 ? <SheetAction label="No actions available" subtitle="Owners and other moderators cannot be moderated here." onPress={onClose} /> : null}
        {actions.map((a) => (
          <SheetAction key={a} label={MEMBER_ACTION_COPY[a].label} icon={ICON[a]} danger={MEMBER_ACTION_COPY[a].destructive} onPress={() => setAction(a)} />
        ))}
      </Sheet>
      <ReasonSheet
        visible={!!target && !!action}
        onClose={() => {
          setAction(null);
          onClose();
        }}
        title={copy ? `${copy.label}: ${target?.full_name ?? ''}` : ''}
        description={copy?.detail}
        confirmLabel={copy?.verb ?? 'Confirm'}
        destructive={copy?.destructive}
        onSubmit={async (reason) => {
          if (!target || !action) return;
          try {
            await mod.mutateAsync({ groupId, userId: target.user_id, action, reason });
            toast.success('Done. It is recorded in the moderation log.');
            setAction(null);
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
    </>
  );
}

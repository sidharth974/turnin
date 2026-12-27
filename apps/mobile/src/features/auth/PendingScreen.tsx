import { Hourglass, ShieldAlert } from 'lucide-react-native';
import { View } from 'react-native';

import { EmptyState } from '@/components/ui/feedback';
import { ScreenScaffold } from '@/components/ui/layout';
import { Button } from '@/components/ui/primitives';
import { signOut } from '@/lib/auth';
import { useProfile } from '@/providers/profile-provider';

/** Shown to professors awaiting admin approval, and to rejected / suspended accounts. */
export function PendingScreen() {
  const { me, refetch } = useProfile();
  const status = me?.status;
  const blocked = status === 'rejected' || status === 'suspended';
  return (
    <ScreenScaffold title="Turnin" bare width="narrow" contentStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <EmptyState
        icon={blocked ? ShieldAlert : Hourglass}
        title={status === 'rejected' ? 'Your request was declined' : status === 'suspended' ? 'Your account is suspended' : 'Waiting for approval'}
        message={
          status === 'rejected'
            ? 'An administrator declined this professor account. If you think this is a mistake, contact your institution.'
            : status === 'suspended'
              ? 'Contact your institution administrator to restore access.'
              : 'Professor accounts are verified before they can create courses. You will get a notification as soon as an administrator approves you.'
        }
        action={
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            {!blocked ? <Button label="Check status" onPress={refetch} /> : null}
            <Button label="Sign out" variant="ghost" onPress={() => void signOut()} />
          </View>
        }
      />
    </ScreenScaffold>
  );
}

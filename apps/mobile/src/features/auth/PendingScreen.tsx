import { Hourglass, ShieldAlert } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/brand/logo';
import { EmptyState } from '@/components/ui/feedback';
import { FadeRise } from '@/components/ui/motion';
import { Button } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { signOut } from '@/lib/auth';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';

/** Shown to professors awaiting admin approval, and to rejected / suspended accounts. */
export function PendingScreen() {
  const { me, refetch } = useProfile();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const status = me?.status;
  const blocked = status === 'rejected' || status === 'suspended';
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 24, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Logo size={24} color={colors.accent} markColor={colors.onAccent} />
        <Text size={16} weight="medium">
          Turnin
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: insets.bottom + 48 }}>
        <FadeRise style={{ width: '100%', maxWidth: 440, alignSelf: 'center' }}>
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
                <Button label="Sign out" variant="secondary" onPress={() => void signOut()} />
              </View>
            }
          />
        </FadeRise>
      </ScrollView>
    </View>
  );
}

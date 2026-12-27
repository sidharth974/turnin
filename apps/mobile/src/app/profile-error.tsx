import { ErrorState } from '@/components/ui/feedback';
import { ScreenScaffold } from '@/components/ui/layout';
import { Button } from '@/components/ui/primitives';
import { signOut } from '@/lib/auth';
import { useProfile } from '@/providers/profile-provider';

/** Profile could not be loaded (network/server). Retry or sign out. */
export default function ProfileErrorScreen() {
  const { error, refetch } = useProfile();
  return (
    <ScreenScaffold title="Turnin" bare>
      <ErrorState error={error} onRetry={refetch} />
      <Button label="Sign out" variant="ghost" onPress={() => void signOut()} />
    </ScreenScaffold>
  );
}

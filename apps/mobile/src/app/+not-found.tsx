import { SearchX } from 'lucide-react-native';
import { useRouter } from 'expo-router';

import { EmptyState } from '@/components/ui/feedback';
import { ScreenScaffold } from '@/components/ui/layout';
import { Button } from '@/components/ui/primitives';

export default function NotFound() {
  const router = useRouter();
  return (
    <ScreenScaffold title="Not found" back>
      <EmptyState icon={SearchX} title="This page does not exist" message="The link may be old or you may not have access to it." action={<Button label="Go home" onPress={() => router.replace('/')} />} />
    </ScreenScaffold>
  );
}

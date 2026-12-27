import { View } from 'react-native';

import { CourseDot } from '@/components/ui/course';
import { Text } from '@/components/ui/text';

/** Quiet one-line course identity under the screen title: an 8 px course dot + `code · term · …`. The title itself lives in the header. */
export function CourseMeta({ color, parts }: { color?: string | number | null; parts: (string | null | undefined | false)[] }) {
  const text = parts.filter(Boolean).join('  ·  ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <CourseDot color={color} size={8} />
      <Text size={13} weight="medium" color="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
        {text}
      </Text>
    </View>
  );
}

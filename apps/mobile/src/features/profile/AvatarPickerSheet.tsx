import { Shuffle } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button, Chip } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { AVATAR_CREDITS, AVATAR_STYLES } from '@/lib/avatar';
import { encodeAvatar, parseAvatar, randomAvatarSeed, STARTER_SEEDS, type AvatarStyleCode } from '@/lib/avatar-code';
import { useTheme } from '@/theme/theme-provider';

/**
 * Pick an avatar: choose a DiceBear style, then a seed (or shuffle). `onPick(code)`; `onPick(null)` = use initials.
 * Codes look like `db:lo:sunny` (see lib/avatar-code.ts).
 */
export function AvatarPickerSheet({ visible, onClose, current, name, onPick }: { visible: boolean; onClose: () => void; current: string | null | undefined; name?: string | null; onPick: (code: string | null) => void }) {
  const { colors } = useTheme();
  const parsed = parseAvatar(current);
  const [style, setStyle] = useState<AvatarStyleCode>(parsed?.style ?? 'lo');
  const [seeds, setSeeds] = useState<string[]>([...STARTER_SEEDS]);

  return (
    <Sheet visible={visible} onClose={onClose} title="Choose your avatar">
      <View style={{ gap: 14, paddingHorizontal: 8 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
          {AVATAR_STYLES.map((s) => (
            <Chip key={s.code} label={s.label} selected={s.code === style} onPress={() => setStyle(s.code)} />
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
          {seeds.map((seed) => {
            const code = encodeAvatar(style, seed);
            const on = current === code;
            return (
              <Pressable
                key={seed}
                accessibilityRole="button"
                accessibilityLabel={`Avatar ${seed}`}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  onPick(code);
                  onClose();
                }}
                style={{ padding: 3, borderRadius: 999, borderWidth: 3, borderColor: on ? colors.accentInk : 'transparent' }}>
                <Avatar code={code} name={name} size={64} />
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
          <Button label="Shuffle" icon={Shuffle} variant="secondary" compact onPress={() => setSeeds(Array.from({ length: 12 }, randomAvatarSeed))} />
          <Button
            label="Use my initials"
            variant="ghost"
            compact
            onPress={() => {
              onPick(null);
              onClose();
            }}
          />
        </View>
        <Text variant="caption" color="muted" align="center">
          {AVATAR_CREDITS}
        </Text>
      </View>
    </Sheet>
  );
}

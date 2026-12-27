import { useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { isHovered } from '@/components/ui/motion';
import { useWebKeys } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';
import { HAIRLINE } from '@/components/ui/primitives';

export type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
type DialogState = { title: string; message?: string; buttons: DialogButton[] } | null;

let listener: ((s: DialogState) => void) | null = null;

/** Themed `Alert.alert` replacement (same shape). Needs <AppDialogHost /> mounted once (the root layout does). */
export function showAlert(title: string, message?: string, buttons?: DialogButton[]) {
  const b = buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }];
  if (listener) listener({ title, message, buttons: b });
}

/**
 * Promise-based confirmation, for destructive actions only (use toasts for success).
 * `if (await confirm('Delete course?', 'This cannot be undone.', { confirmLabel: 'Delete', destructive: true })) ...`
 */
export function confirm(title: string, message?: string, opts: { confirmLabel?: string; cancelLabel?: string; destructive?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    showAlert(title, message, [
      { text: opts.cancelLabel ?? 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: opts.confirmLabel ?? 'Confirm', style: opts.destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]);
  });
}

export function AppDialogHost() {
  const { colors } = useTheme();
  const [state, setState] = useState<DialogState>(null);
  useEffect(() => {
    listener = setState;
    return () => {
      listener = null;
    };
  }, []);
  const cancel = state?.buttons.find((b) => b.style === 'cancel');
  const primary = state ? (state.buttons.find((b) => b.style !== 'cancel') ?? state.buttons[0]) : undefined;
  const close = (b?: DialogButton) => {
    setState(null);
    b?.onPress?.();
  };
  // Web keyboard: Escape = cancel, Enter = the primary (non-cancel) button, except destructive ones need a click.
  useWebKeys(!!state, {
    escape: () => close(cancel),
    enter: primary && primary.style !== 'destructive' ? () => close(primary) : undefined,
  });
  if (!state) return null;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => close(cancel)}>
      <Pressable accessibilityLabel="Dismiss" onPress={() => close(cancel)} style={{ flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Pressable
          accessible={false}
          onPress={() => {}}
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={{ width: '100%', maxWidth: 380, borderRadius: radius.sheet, backgroundColor: colors.surface, borderWidth: HAIRLINE, borderColor: colors.border, padding: 24, gap: 8 }}>
          <Text variant="section" accessibilityRole="header">
            {state.title}
          </Text>
          {state.message ? (
            <Text variant="body" color="muted">
              {state.message}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            {state.buttons.map((b, i) => {
              const destructive = b.style === 'destructive';
              const secondary = b.style === 'cancel';
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  onPress={() => close(b)}
                  style={(st) => ({
                    minHeight: 40,
                    justifyContent: 'center',
                    paddingHorizontal: 18,
                    borderRadius: 999,
                    borderWidth: secondary ? 1 : 0,
                    borderColor: colors.border,
                    backgroundColor: secondary ? colors.surface2 : destructive ? colors.danger : colors.accent,
                    opacity: st.pressed ? 0.8 : isHovered(st) ? 0.92 : 1,
                  })}>
                  <Text size={14} weight="medium" style={{ color: secondary ? colors.text : destructive ? colors.onDanger : colors.onAccent }}>
                    {b.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

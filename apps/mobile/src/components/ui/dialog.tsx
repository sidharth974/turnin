import { Check, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Modal, Pressable, ScrollView, View } from 'react-native';

import { EASE, USE_NATIVE_DRIVER, useReducedMotion } from '@/components/ui/motion';
import { Button, HAIRLINE, IconButton } from '@/components/ui/primitives';
import { useWebKeys } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { previewFlag } from '@/lib/preview-flags';
import { radius } from '@/theme/tokens';

export type DialogAction = { label: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger'; loading?: boolean; disabled?: boolean };
export type StepperStep = { title: string; description?: string; /** Rendered under the title of the active step (buttons, forms). */ content?: ReactNode };

/**
 * Vertical stepper (like "Link a paid API key"): 24 px circle markers joined by a hairline. Active = filled near-black
 * dot, done = filled with a check, upcoming = hollow grey ring. Only the active step shows its description and `content`.
 */
export function Stepper({ steps, current }: { steps: StepperStep[]; current: number }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="list">
      {steps.map((st, i) => {
        const active = i === current;
        const done = i < current;
        const last = i === steps.length - 1;
        return (
          <View key={st.title} accessibilityRole="none" accessibilityLabel={`Step ${i + 1} of ${steps.length}: ${st.title}${active ? ', current' : done ? ', done' : ''}`} style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ alignItems: 'center', width: 24 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: active || done ? colors.accent : 'transparent', borderWidth: active || done ? 0 : 1.5, borderColor: colors.border }}>
                {active ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.onAccent }} /> : done ? <Check size={14} color={colors.onAccent} strokeWidth={2} /> : null}
              </View>
              {!last ? <View style={{ width: 1, flex: 1, minHeight: 12, backgroundColor: colors.border, marginVertical: 2 }} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : 14, gap: 6, minHeight: last ? 24 : 40 }}>
              <Text size={15} weight="regular" style={{ color: active || done ? colors.text : colors.muted, lineHeight: 24 }}>
                {st.title}
              </Text>
              {active && st.description ? (
                <Text size={13} color="muted">
                  {st.description}
                </Text>
              ) : null}
              {active ? st.content : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Centred rounded-20 dialog: 18/400 title row with an X, optional vertical `Stepper`, free children, and a row of pill
 * buttons (primary black / secondary outline). Fades + scales in 180 ms; closes on scrim tap, X, Escape and Android back.
 */
export function Dialog({ visible, onClose, title, children, steps, step = 0, actions, dismissible = true, keys = true, role, maxWidth = 420 }: { visible: boolean; onClose: () => void; title: string; children?: ReactNode; steps?: StepperStep[]; step?: number; actions?: DialogAction[]; /** false = no X / scrim dismissal (busy states). */ dismissible?: boolean; /** false = the caller handles Escape itself. */ keys?: boolean; role?: 'alert' | 'dialog'; maxWidth?: number }) {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMounted(true);
      if (reduce) t.setValue(1);
      else Animated.timing(t, { toValue: 1, duration: 180, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }).start();
    } else if (mounted) {
      if (reduce) {
        t.setValue(0);
        setMounted(false);
      } else Animated.timing(t, { toValue: 0, duration: 120, useNativeDriver: USE_NATIVE_DRIVER }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const close = () => {
    if (dismissible) onClose();
  };
  useWebKeys(visible && keys, { escape: close });
  return (
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <Animated.View style={{ flex: 1, opacity: t }}>
        <Pressable accessibilityLabel="Dismiss" accessibilityRole="button" onPress={close} style={{ flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <Animated.View style={{ width: '100%', maxWidth, maxHeight: '90%', transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }] }}>
            <Pressable accessible={false} onPress={() => {}} accessibilityViewIsModal accessibilityRole={role === 'alert' ? 'alert' : undefined} style={{ borderRadius: radius.sheet, backgroundColor: colors.surface, borderWidth: HAIRLINE, borderColor: colors.border, padding: 20, gap: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}>
                <Text size={18} weight="regular" style={{ flex: 1 }} accessibilityRole="header">
                  {title}
                </Text>
                {dismissible ? <IconButton icon={X} label="Close" box={32} onPress={onClose} /> : null}
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 16 }}>
                {steps ? <Stepper steps={steps} current={step} /> : null}
                {children}
              </ScrollView>
              {actions && actions.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>
                  {actions.map((a) => (
                    <Button key={a.label} label={a.label} variant={a.variant ?? 'secondary'} loading={a.loading} disabled={a.disabled} onPress={a.onPress} style={{ marginVertical: 0 }} />
                  ))}
                </View>
              ) : null}
            </Pressable>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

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
  const [state, setState] = useState<DialogState>(null);
  const [demo, setDemo] = useState(false);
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
  useEffect(() => {
    if (previewFlag('dialog', 'confirm')) showAlert('Delete course?', 'Students lose access and all submissions are removed. This cannot be undone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive' }]);
    if (previewFlag('dialog', 'steps')) setDemo(true); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);
  // Keep the last content while the dialog fades out.
  const [last, setLast] = useState<DialogState>(null);
  useEffect(() => {
    if (state) setLast(state); // eslint-disable-line react-hooks/set-state-in-effect
  }, [state]);
  const shown = state ?? last;
  if (demo)
    return (
      <Dialog
        visible
        onClose={() => setDemo(false)}
        title="Join a course"
        steps={[
          { title: 'Enter the join code', description: 'Ask your professor for the six-character code.', content: <Button label="Enter code" variant="secondary" compact onPress={() => {}} /> },
          { title: 'Confirm the course' },
          { title: 'Start submitting' },
        ]}
        actions={[{ label: 'Cancel', onPress: () => setDemo(false) }, { label: 'Continue', variant: 'primary', onPress: () => setDemo(false) }]}
      />
    );
  if (!shown) return null;
  return (
    <Dialog
      visible={!!state}
      onClose={() => close(cancel)}
      keys={false}
      role="alert"
      title={shown.title}
      maxWidth={380}
      actions={shown.buttons.map((b) => ({ label: b.text, variant: b.style === 'cancel' ? 'secondary' : b.style === 'destructive' ? 'danger' : 'primary', onPress: () => close(b) }))}>
      {shown.message ? (
        <Text variant="body" color="muted">
          {shown.message}
        </Text>
      ) : null}
    </Dialog>
  );
}

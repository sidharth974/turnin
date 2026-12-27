import { X } from 'lucide-react-native';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, PanResponder, Platform, Pressable, ScrollView, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EASE, USE_NATIVE_DRIVER, useReducedMotion } from '@/components/ui/motion';
import { HAIRLINE, IconButton } from '@/components/ui/primitives';
import { useWebKeys } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { DRAWER_MAX } from '@/theme/tokens';

export const DRAWER_MS = 250;
/** Width of a drawer: min(86% of the window, 360). */
export const drawerWidth = (windowWidth: number, max = DRAWER_MAX) => Math.min(Math.round(windowWidth * 0.86), max);

/** Drawers set this so `Sheet`-like children (and `DrawerSection`) know the panel is on screen. */
const DrawerCtx = createContext<{ close: () => void } | null>(null);
export const useDrawer = () => useContext(DrawerCtx);

export type DrawerProps = {
  visible: boolean;
  onClose: () => void;
  side?: 'left' | 'right';
  /** Header title (left). With no title and no actions the header row is just the close button. */
  title?: string;
  /** Small icon actions placed before the X (e.g. `IconButton`s). */
  actions?: ReactNode;
  /** Replace the whole header row (the left drawer draws its own logo row). Close with `useDrawer().close`. */
  header?: ReactNode;
  /** Fixed bottom area (e.g. account row). */
  footer?: ReactNode;
  children: ReactNode;
  /**
   * Wide screens: render in the layout flow as a docked panel (no scrim, no animation, stays open) instead of an
   * overlay. The parent decides where it sits (usually a flex row sibling of the content).
   */
  dock?: boolean;
  width?: number;
  /** Content fills the whole panel itself (no header row, no scroll view, no insets): used by the nav drawer. */
  bare?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Web only: keep Tab focus inside `node` while `active`, move focus in on open and restore it on close. */
function useFocusTrap(active: boolean, node: unknown) {
  useEffect(() => {
    if (Platform.OS !== 'web' || !active || typeof document === 'undefined') return;
    const el = node as HTMLElement | null;
    if (!el || typeof el.querySelectorAll !== 'function') return;
    const prev = document.activeElement as HTMLElement | null;
    const SEL = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';
    const items = () => Array.from(el.querySelectorAll<HTMLElement>(SEL)).filter((n) => n.offsetParent !== null || n === document.activeElement);
    const t = setTimeout(() => {
      el.setAttribute('tabindex', '-1');
      (items()[0] ?? el).focus({ preventScroll: true });
    }, DRAWER_MS / 2);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const list = items();
      if (list.length === 0) {
        e.preventDefault();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const cur = document.activeElement;
      if (e.shiftKey && (cur === first || cur === el)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && cur === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      prev?.focus?.({ preventScroll: true });
    };
  }, [active, node]);
}

function Header({ title, actions, onClose, header }: { title?: string; actions?: ReactNode; onClose: () => void; header?: ReactNode }) {
  if (header) return <>{header}</>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 52, paddingLeft: 16, paddingRight: 8 }}>
      <Text size={15} weight="regular" style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">
        {title ?? ''}
      </Text>
      {actions}
      <IconButton icon={X} label="Close" onPress={onClose} />
    </View>
  );
}

function Panel({ side, title, actions, header, footer, children, onClose, bare, dock, style }: Omit<DrawerProps, 'visible' | 'width'>) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const edge = side === 'left' ? { borderRightWidth: HAIRLINE } : { borderLeftWidth: HAIRLINE };
  if (bare) {
    return (
      <DrawerCtx.Provider value={{ close: onClose }}>
        <View style={[{ flex: 1, backgroundColor: colors.bg, borderColor: colors.divider }, edge, style]}>{children}</View>
      </DrawerCtx.Provider>
    );
  }
  return (
    <DrawerCtx.Provider value={{ close: onClose }}>
      <View style={[{ flex: 1, backgroundColor: colors.bg, borderColor: colors.divider, paddingTop: insets.top, paddingBottom: dock ? 0 : insets.bottom }, edge, style]}>
        <Header title={title} actions={actions} onClose={onClose} header={header} />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
        {footer}
      </View>
    </DrawerCtx.Provider>
  );
}

/**
 * Side panel from either edge. Overlay mode (default): scrim (dark 40%), slides in 250 ms ease-out, closes on scrim tap,
 * swipe towards its edge, Escape and Android back; focus is trapped inside on web; safe-area aware. With `dock` it is a
 * plain flex child (right "Run settings" style panel on wide screens) with the same header and body.
 * Put `DrawerSection`s (hairline separated) in the body.
 */
export function Drawer(props: DrawerProps) {
  const { visible, onClose, side = 'left', dock, width } = props;
  const win = useWindowDimensions();
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const [t] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new Animated.Value(0));
  const [panelNode, setPanelNode] = useState<unknown>(null);
  const w = width ?? drawerWidth(win.width);
  const dir = side === 'left' ? -1 : 1;

  useEffect(() => {
    if (dock) return;
    if (visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMounted(true);
      drag.setValue(0);
      if (reduce) t.setValue(1);
      else Animated.timing(t, { toValue: 1, duration: DRAWER_MS, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }).start();
    } else if (mounted) {
      if (reduce) {
        t.setValue(0);
        setMounted(false);
      } else {
        Animated.timing(t, { toValue: 0, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }).start(({ finished }) => {
          if (finished) setMounted(false);
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, dock]);

  useWebKeys(visible && !dock, { escape: onClose });
  useFocusTrap(visible && !dock && mounted, panelNode);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5 && Math.sign(g.dx) === dir,
      onPanResponderMove: (_e, g) => drag.setValue(Math.sign(g.dx) === dir ? g.dx : 0),
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) > 70 || Math.abs(g.vx) > 0.6) onCloseRef.current();
        Animated.timing(drag, { toValue: 0, duration: 150, easing: EASE, useNativeDriver: USE_NATIVE_DRIVER }).start();
      },
      onPanResponderTerminate: () => drag.setValue(0),
    }),
  );

  if (dock) {
    if (!visible) return null;
    return (
      <View style={{ width: w, alignSelf: 'stretch' }}>
        <Panel {...props} side={side} />
      </View>
    );
  }
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <ScrimAndPanel side={side} w={w} t={t} drag={drag} onClose={onClose} setPanelNode={setPanelNode} handlers={pan.panHandlers}>
        <Panel {...props} side={side} />
      </ScrimAndPanel>
    </Modal>
  );
}

function ScrimAndPanel({ side, w, t, drag, onClose, setPanelNode, handlers, children }: { side: 'left' | 'right'; w: number; t: Animated.Value; drag: Animated.Value; onClose: () => void; setPanelNode: (n: never) => void; handlers: object; children: ReactNode }) {
  const { colors } = useTheme();
  const from = side === 'left' ? -w : w;
  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, opacity: t }}>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={{ flex: 1, backgroundColor: colors.scrim }} />
      </Animated.View>
      <Animated.View
        ref={setPanelNode}
        accessibilityViewIsModal
        {...handlers}
        style={{ position: 'absolute', top: 0, bottom: 0, [side]: 0, width: w, transform: [{ translateX: Animated.add(t.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }), drag) }] }}>
        {children}
      </Animated.View>
    </View>
  );
}

/** Body section of a drawer: hairline on top (except the first), 16 px padding, 12 px gap. */
export function DrawerSection({ children, first, gap = 12, title }: { children: ReactNode; first?: boolean; gap?: number; /** Plain 13/500 muted heading. */ title?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 16, gap, borderTopWidth: first ? 0 : HAIRLINE, borderTopColor: colors.divider }}>
      {title ? (
        <Text size={13} weight="medium" color="muted">
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/**
 * Drop-in replacement for `Sheet` for FILTERS and SETTINGS: same props, but opens as a right-hand panel (title + X header,
 * scrollable body with 10 px padding so `SheetAction` rows line up). Use `Sheet` only for pickers and short confirmations.
 */
export function SidePanel({ visible, onClose, title, children, actions }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <Drawer visible={visible} onClose={onClose} side="right" title={title} actions={actions}>
      <View style={{ padding: 10, gap: 4 }}>{children}</View>
    </Drawer>
  );
}

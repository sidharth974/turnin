import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, type ComponentRef, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Modal, Pressable, useWindowDimensions, View } from 'react-native';

import { Button , HAIRLINE } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

export const TOUR_KEY = 'turnin.tour_seen';

export type ViewRef = ComponentRef<typeof View>;
export type TourStep = { id: string; title: string; body: string };

/** The 4 coachmarks. `id` must match a `useTourTarget(id)` registered by the shell (tabs/sidebar/bell). */
export const TOUR_STEPS: TourStep[] = [
  { id: 'nav-home', title: 'Your home', body: 'Everything due soon, new grades and announcements land here first.' },
  { id: 'nav-courses', title: 'Courses', body: 'Open a course to see assignments, notes, the schedule and to ask doubts.' },
  { id: 'bell', title: 'Notifications', body: 'Deadline reminders, grades and replies to your doubts show up here.' },
  { id: 'nav-profile', title: 'Profile and theme', body: 'Change your look, edit your profile, or replay this tour any time.' },
];

type Ctx = {
  register: (id: string, ref: RefObject<ViewRef | null>) => () => void;
  /** Start the tour (e.g. from Profile > Replay tour). */
  start: () => void;
  /** Start only when the user has not seen it yet. */
  startIfNew: () => void;
};
const TourCtx = createContext<Ctx>({ register: () => () => {}, start: () => {}, startIfNew: () => {} });

type Rect = { x: number; y: number; width: number; height: number };

export function TourProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const targets = useRef(new Map<string, RefObject<ViewRef | null>>());
  const [step, setStep] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);

  const register = useCallback((id: string, ref: RefObject<ViewRef | null>) => {
    targets.current.set(id, ref);
    return () => {
      if (targets.current.get(id) === ref) targets.current.delete(id);
    };
  }, []);

  const finish = useCallback(() => {
    setStep(null);
    setRect(null);
    AsyncStorage.setItem(TOUR_KEY, '1').catch(() => {});
  }, []);

  // Measure the current target; skip steps whose element is not on screen.
  useEffect(() => {
    if (step === null) return;
    const s = TOUR_STEPS[step];
    const node = targets.current.get(s.id)?.current;
    if (!node) {
      setStep(step + 1 < TOUR_STEPS.length ? step + 1 : null);
      return;
    }
    const id = setTimeout(() => {
      node.measureInWindow((x: number, y: number, width: number, height: number) => {
        if (width === 0 && height === 0) setStep(step + 1 < TOUR_STEPS.length ? step + 1 : null);
        else setRect({ x, y, width, height });
      });
    }, 60);
    return () => clearTimeout(id);
  }, [step]);

  const start = useCallback(() => setStep(0), []);
  const startIfNew = useCallback(() => {
    AsyncStorage.getItem(TOUR_KEY)
      .then((v) => {
        if (!v) setTimeout(() => setStep(0), 700);
      })
      .catch(() => {});
  }, []);

  const value = useMemo(() => ({ register, start, startIfNew }), [register, start, startIfNew]);
  const s = step !== null ? TOUR_STEPS[step] : null;
  const below = rect ? rect.y + rect.height / 2 < H / 2 : true;
  const cardW = Math.min(320, W - 32);
  const left = rect ? Math.max(16, Math.min(W - cardW - 16, rect.x + rect.width / 2 - cardW / 2)) : 16;

  return (
    <TourCtx.Provider value={value}>
      {children}
      <Modal visible={!!s && !!rect} transparent animationType="fade" statusBarTranslucent onRequestClose={finish}>
        {s && rect ? (
          <Pressable accessibilityLabel="Skip tour" onPress={finish} style={{ flex: 1, backgroundColor: colors.scrim }}>
            <View
              pointerEvents="none"
              style={{ position: 'absolute', left: rect.x - 6, top: rect.y - 6, width: rect.width + 12, height: rect.height + 12, borderRadius: radius.field, borderWidth: 1.5, borderColor: colors.text }}
            />
            <Pressable
              accessible
              accessibilityViewIsModal
              onPress={() => {}}
              style={{
                position: 'absolute',
                left,
                width: cardW,
                ...(below ? { top: rect.y + rect.height + 16 } : { bottom: H - rect.y + 16 }),
                backgroundColor: colors.surface,
                borderRadius: radius.card,
                borderWidth: HAIRLINE,
                borderColor: colors.border,
                padding: 20,
                gap: 8,
              }}>
              <Text size={12} weight="medium" color="muted">
                {`${(step ?? 0) + 1} of ${TOUR_STEPS.length}`}
              </Text>
              <Text size={18} lineHeight={24} weight="regular" accessibilityRole="header">
                {s.title}
              </Text>
              <Text variant="meta" color="muted">
                {s.body}
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                <Button label="Skip" variant="ghost" compact onPress={finish} />
                <Button
                  label={(step ?? 0) + 1 === TOUR_STEPS.length ? 'Done' : 'Next'}
                  compact
                  onPress={() => {
                    setRect(null);
                    if ((step ?? 0) + 1 >= TOUR_STEPS.length) finish();
                    else setStep((step ?? 0) + 1);
                  }}
                />
              </View>
            </Pressable>
          </Pressable>
        ) : null}
      </Modal>
    </TourCtx.Provider>
  );
}

export const useTour = () => useContext(TourCtx);

/** Attach to the element a coachmark should point at: `const ref = useTourTarget('bell'); <View ref={ref} collapsable={false} />`. */
export function useTourTarget(id: string) {
  const ref = useRef<ViewRef>(null);
  const { register } = useContext(TourCtx);
  useEffect(() => register(id, ref), [id, register]);
  return ref;
}


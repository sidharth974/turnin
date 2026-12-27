import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { claimRoster, useMe } from '@/lib/api/profile';
import { plural } from '@/lib/format';
import { keys } from '@/lib/query';
import { useAuth } from '@/providers/auth-provider';
import { useToast } from '@/providers/toast-provider';
import { isThemePref, useTheme } from '@/theme/theme-provider';
import { isAccentId } from '@/theme/tokens';
import type { MeRow as Me } from '@/types/db';

type Ctx = {
  /** Turnin profile; null when signed out or not onboarded yet. */
  me: Me | null;
  /** True while the session's profile (and the post-sign-in roster claim) is still loading: show a splash, do not route. */
  loading: boolean;
  error: Error | null;
  refetch: () => void;
  /** Re-run `claim_roster` (the onboarding screen calls this after `complete_onboarding`). Resolves with joined course ids. */
  claim: () => Promise<string[]>;
};

const ProfileCtx = createContext<Ctx>({ me: null, loading: true, error: null, refetch: () => {}, claim: async () => [] });

/**
 * Owns the signed-in user's profile and runs `claim_roster()` once per sign-in BEFORE routing decisions are made
 * (so a student who is on a roster lands in their courses). Also syncs theme mode + accent from the server profile.
 */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const qc = useQueryClient();
  const toast = useToast();
  const { setPref, setAccent } = useTheme();
  const q = useMe();
  const [claimedFor, setClaimedFor] = useState<string | null>(null);
  const claiming = useRef<string | null>(null);

  const claim = useCallback(async (): Promise<string[]> => {
    try {
      const { joined_course_ids } = await claimRoster();
      if (joined_course_ids.length > 0) {
        void qc.invalidateQueries({ queryKey: keys.courses });
        void qc.invalidateQueries({ queryKey: keys.agenda });
        toast.success(`You were added to ${plural(joined_course_ids.length, 'course')}`);
      }
      return joined_course_ids;
    } catch {
      // Not onboarded yet (profile_required) or offline: harmless, the next claim retries.
      return [];
    }
  }, [qc, toast]);

  useEffect(() => {
    if (!uid) return;
    if (claiming.current !== uid) {
      claiming.current = uid;
      void claim().finally(() => setClaimedFor(uid));
    }
    // New sign-in later (same or other user) must claim again before routing.
    return () => {
      claiming.current = null;
      setClaimedFor(null);
    };
  }, [uid, claim]);

  // The server profile is the source of truth for theme once signed in.
  const themePref = q.data?.theme_pref;
  const accentPref = q.data?.accent_theme;
  useEffect(() => {
    if (isThemePref(themePref)) setPref(themePref);
  }, [themePref, setPref]);
  useEffect(() => {
    if (isAccentId(accentPref)) setAccent(accentPref);
  }, [accentPref, setAccent]);

  const value = useMemo<Ctx>(
    () => ({
      me: uid ? (q.data ?? null) : null,
      loading: !!uid && (q.isLoading || claimedFor !== uid),
      error: (q.error as Error | null) ?? null,
      refetch: () => void q.refetch(),
      claim,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uid, q.data, q.isLoading, q.error, claimedFor, claim],
  );
  return <ProfileCtx.Provider value={value}>{children}</ProfileCtx.Provider>;
}

export const useProfile = () => useContext(ProfileCtx);

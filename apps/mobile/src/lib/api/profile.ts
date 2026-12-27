import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { readOne, rpc, view } from '@/lib/api/core';
import { keys } from '@/lib/query';
import { useAuth } from '@/providers/auth-provider';
import type { MeRow as Me, MemberRole as Role } from '@/types/db';

/** Current user's Turnin profile row from `v_me`; `null` when the user has not finished onboarding yet. */
export function useMe() {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  return useQuery({
    queryKey: keys.me(uid ?? 'none'),
    enabled: !!uid,
    staleTime: 60_000,
    queryFn: () => readOne<Me>(view('v_me').limit(1)),
  });
}

export type OnboardingInput = { role: Extract<Role, 'student' | 'professor'>; full_name: string; roll_no?: string | null; avatar_code?: string | null };

/** `complete_onboarding` then `claim_roster` (so roster courses appear immediately). Resolves with the new profile. */
export function useCompleteOnboarding() {
  const qc = useQueryClient();
  const { session } = useAuth();
  const uid = session?.user.id ?? 'none';
  return useMutation({
    mutationFn: async (input: OnboardingInput) => {
      const me = await rpc<Me>('complete_onboarding', {
        p_role: input.role,
        p_full_name: input.full_name.trim(),
        p_roll_no: input.role === 'student' ? input.roll_no?.trim() || null : null,
        p_avatar_code: input.avatar_code ?? null,
      });
      return me;
    },
    onSuccess: (me) => {
      qc.setQueryData(keys.me(uid), me);
      void qc.invalidateQueries({ queryKey: keys.me(uid) });
    },
  });
}

export type ProfilePatch = {
  full_name?: string;
  roll_no?: string | null;
  avatar_code?: string | null;
  accent_theme?: string | null;
  theme_pref?: string | null;
};

/** `update_profile` with an optimistic cache update. */
export function useUpdateProfile() {
  const qc = useQueryClient();
  const { session } = useAuth();
  const uid = session?.user.id ?? 'none';
  return useMutation({
    mutationFn: async (patch: ProfilePatch) => {
      await rpc('update_profile', {
        p_full_name: patch.full_name ?? null,
        p_roll_no: patch.roll_no ?? null,
        p_avatar_code: patch.avatar_code ?? null,
        p_accent_theme: patch.accent_theme ?? null,
        p_theme_pref: patch.theme_pref ?? null,
      });
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: keys.me(uid) });
      const prev = qc.getQueryData<Me | null>(keys.me(uid));
      if (prev) qc.setQueryData<Me>(keys.me(uid), { ...prev, ...definedOnly(patch) } as Me);
      return { prev };
    },
    onError: (_e, _p, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.me(uid), ctx.prev);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: keys.me(uid) }),
  });
}

function definedOnly<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Register this device's push token (called by `lib/push.ts`). */
export const registerPushToken = (token: string, platform: string) => rpc('register_push_token', { p_token: token, p_platform: platform });
export const unregisterPushToken = (token: string) => rpc('unregister_push_token', { p_token: token });

export type ClaimResult = { joined_course_ids: string[] };
/** Idempotent: adds the signed-in user to every roster course their verified email/phone matches. */
export async function claimRoster(): Promise<ClaimResult> {
  const r = await rpc<ClaimResult | null>('claim_roster');
  return { joined_course_ids: r?.joined_course_ids ?? [] };
}

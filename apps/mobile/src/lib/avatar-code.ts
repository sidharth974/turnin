/**
 * Avatars are stored in `profiles.avatar_code` as `db:<style>:<seed>` (DiceBear, static, CC0/CC BY).
 * Anything else (or null) means "no avatar chosen": the UI shows initials.
 */
export const AVATAR_STYLE_CODES = ['lo', 'ad', 'no', 'mi', 'bs', 'av', 'op', 'bo', 'px', 'th', 'sh'] as const;
export type AvatarStyleCode = (typeof AVATAR_STYLE_CODES)[number];

export const encodeAvatar = (style: AvatarStyleCode, seed: string) => `db:${style}:${seed.replace(/[^a-z0-9]/gi, '').slice(0, 10)}`;

export function parseAvatar(v: string | null | undefined): { style: AvatarStyleCode; seed: string } | null {
  if (!v || !v.startsWith('db:')) return null;
  const [, style, ...rest] = v.split(':');
  const seed = rest.join(':');
  if (!seed || !(AVATAR_STYLE_CODES as readonly string[]).includes(style)) return null;
  return { style: style as AvatarStyleCode, seed };
}

export const randomAvatarSeed = () => Math.random().toString(36).slice(2, 10);

/** Fixed starter seeds shown in the picker for each style. */
export const STARTER_SEEDS = ['sunny', 'mochi', 'pixel', 'orbit', 'ember', 'luna', 'koda', 'zephyr', 'maple', 'nova', 'river', 'tango'] as const;

const PASTELS = ['b6e3f4', 'c0aede', 'd1d4f9', 'ffd5dc', 'ffdfbf', 'c7f0d8', 'fff3b0'] as const;
/** Deterministic pastel background (no `#`) for a seed. */
export function pastelForSeed(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  return PASTELS[h % PASTELS.length];
}

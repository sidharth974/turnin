import * as adventurer from '@dicebear/adventurer';
import * as avataaars from '@dicebear/avataaars';
import * as bigSmile from '@dicebear/big-smile';
import * as bottts from '@dicebear/bottts';
import { createAvatar } from '@dicebear/core';
import * as lorelei from '@dicebear/lorelei';
import * as micah from '@dicebear/micah';
import * as notionists from '@dicebear/notionists';
import * as openPeeps from '@dicebear/open-peeps';
import * as pixelArt from '@dicebear/pixel-art';
import * as shapes from '@dicebear/shapes';
import * as thumbs from '@dicebear/thumbs';

import { pastelForSeed, type AvatarStyleCode } from '@/lib/avatar-code';

/** DiceBear styles offered in the picker. */
export const AVATAR_STYLES: { code: AvatarStyleCode; label: string; style: Parameters<typeof createAvatar>[0] }[] = [
  { code: 'lo', label: 'Portrait', style: lorelei as never },
  { code: 'no', label: 'Sketch', style: notionists as never },
  { code: 'mi', label: 'Micah', style: micah as never },
  { code: 'ad', label: 'Adventurer', style: adventurer as never },
  { code: 'bs', label: 'Big smile', style: bigSmile as never },
  { code: 'av', label: 'Cartoon', style: avataaars as never },
  { code: 'op', label: 'Peeps', style: openPeeps as never },
  { code: 'bo', label: 'Robots', style: bottts as never },
  { code: 'px', label: 'Pixel', style: pixelArt as never },
  { code: 'th', label: 'Critter', style: thumbs as never },
  { code: 'sh', label: 'Shapes', style: shapes as never },
];

export const AVATAR_CREDITS =
  'Avatars by DiceBear. Adventurer by Lisa Wischofsky, Micah by Micah Lanier, Big Smile by Ashley Seo (CC BY 4.0); Cartoon and Robots by Pablo Stanley.';

const cache = new Map<string, string>();

/** SVG markup for an avatar; `bg` is a `#RRGGBB` colour or undefined for a seeded pastel. */
export function avatarSvg(code: AvatarStyleCode, seed: string, bg?: string | null): string {
  const key = `${code}|${seed}|${bg ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const def = AVATAR_STYLES.find((s) => s.code === code) ?? AVATAR_STYLES[0];
  const bgHex = (bg ? bg.replace('#', '') : pastelForSeed(seed)).toLowerCase();
  const svg = createAvatar(def.style, { seed, backgroundColor: [bgHex] }).toString().replace(/<metadata>[\s\S]*?<\/metadata>/, '');
  if (cache.size > 300) cache.clear();
  cache.set(key, svg);
  return svg;
}

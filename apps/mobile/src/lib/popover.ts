/** Pure placement maths for anchored popovers/menus (no React, unit tested). */
export type Rect = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };
export type PopoverPlacement = { left: number; top: number; maxHeight: number; side: 'below' | 'above' };

/**
 * Place a popover of `size` next to `anchor` inside `win`.
 * Below the anchor by default; flips above when it does not fit below and there is more room above.
 * `align: 'start'` lines the left edges up, `'end'` the right edges. Always clamped inside the window with `margin`.
 */
export function placePopover(anchor: Rect, size: Size, win: Size, opts: { align?: 'start' | 'end'; gap?: number; margin?: number; prefer?: 'below' | 'above' } = {}): PopoverPlacement {
  const { align = 'start', gap = 6, margin = 8, prefer = 'below' } = opts;
  const roomBelow = win.height - (anchor.y + anchor.height) - gap - margin;
  const roomAbove = anchor.y - gap - margin;
  const fitsBelow = size.height <= roomBelow;
  const fitsAbove = size.height <= roomAbove;
  let side: 'below' | 'above';
  if (prefer === 'above') side = fitsAbove || (!fitsBelow && roomAbove >= roomBelow) ? 'above' : 'below';
  else side = fitsBelow || (!fitsAbove && roomBelow >= roomAbove) ? 'below' : 'above';
  const maxHeight = Math.max(80, side === 'below' ? roomBelow : roomAbove);
  const h = Math.min(size.height, maxHeight);
  const top = side === 'below' ? anchor.y + anchor.height + gap : anchor.y - gap - h;
  let left = align === 'end' ? anchor.x + anchor.width - size.width : anchor.x;
  left = Math.min(Math.max(margin, left), Math.max(margin, win.width - size.width - margin));
  return { left, top: Math.max(margin, top), maxHeight, side };
}

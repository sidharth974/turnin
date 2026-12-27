import { placePopover } from '@/lib/popover';

const win = { width: 400, height: 800 };
describe('placePopover', () => {
  it('opens below the anchor, aligned to its start', () => {
    const p = placePopover({ x: 20, y: 100, width: 40, height: 40 }, { width: 200, height: 160 }, win);
    expect(p.side).toBe('below');
    expect(p.top).toBe(146);
    expect(p.left).toBe(20);
  });
  it('aligns to the end edge and clamps to the window', () => {
    const p = placePopover({ x: 350, y: 20, width: 40, height: 40 }, { width: 220, height: 100 }, win, { align: 'end' });
    expect(p.left).toBe(170);
    const q = placePopover({ x: 380, y: 20, width: 40, height: 40 }, { width: 220, height: 100 }, win);
    expect(q.left).toBe(400 - 220 - 8);
  });
  it('flips above when there is no room below', () => {
    const p = placePopover({ x: 20, y: 740, width: 40, height: 40 }, { width: 200, height: 220 }, win);
    expect(p.side).toBe('above');
    expect(p.top).toBe(740 - 6 - 220);
  });
  it('stays below when neither side fits but below has more room, and caps the height', () => {
    const p = placePopover({ x: 0, y: 100, width: 40, height: 40 }, { width: 200, height: 2000 }, win);
    expect(p.side).toBe('below');
    expect(p.maxHeight).toBe(800 - 140 - 6 - 8);
  });
  it('honours prefer=above when it fits', () => {
    const p = placePopover({ x: 20, y: 500, width: 40, height: 40 }, { width: 200, height: 160 }, win, { prefer: 'above' });
    expect(p.side).toBe('above');
  });
});

import { parseBlocks, parseInline, safeHref } from '@/lib/markdownish';

describe('parseInline', () => {
  it('parses bold, italic, code', () => {
    expect(parseInline('a **b** *c* `d`')).toEqual([
      { t: 'text', v: 'a ' },
      { t: 'bold', v: [{ t: 'text', v: 'b' }] },
      { t: 'text', v: ' ' },
      { t: 'italic', v: [{ t: 'text', v: 'c' }] },
      { t: 'text', v: ' ' },
      { t: 'code', v: 'd' },
    ]);
  });
  it('only links http(s) and mailto', () => {
    expect(parseInline('[x](javascript:alert(1))').every((n) => n.t === 'text')).toBe(true);
    expect(parseInline('[ok](https://a.edu/x)')).toEqual([{ t: 'link', v: 'ok', href: 'https://a.edu/x' }]);
    expect(safeHref('data:text/html,hi')).toBeNull();
    expect(safeHref('mailto:a@b.co')).toBe('mailto:a@b.co');
  });
  it('linkifies bare urls but not trailing punctuation', () => {
    const out = parseInline('see https://a.edu/x.');
    expect(out[1]).toEqual({ t: 'link', v: 'https://a.edu/x', href: 'https://a.edu/x' });
  });
  it('never emits html: tags stay text', () => {
    expect(parseInline('<script>alert(1)</script>')).toEqual([{ t: 'text', v: '<script>alert(1)</script>' }]);
  });
  it('does not italicise snake_case or math stars', () => {
    expect(parseInline('snake_case_name')).toEqual([{ t: 'text', v: 'snake_case_name' }]);
    expect(parseInline('2 * 3 * 4')).toEqual([{ t: 'text', v: '2 * 3 * 4' }]);
  });
});

describe('parseBlocks', () => {
  it('parses headings, lists, paragraphs and fences', () => {
    const b = parseBlocks('# Title\n\nintro line\nsecond line\n\n- one\n- two\n\n1. a\n2. b\n\n```\ncode **not bold**\n```');
    expect(b.map((x) => x.t)).toEqual(['h', 'p', 'ul', 'ol', 'code']);
    expect(b[2]).toMatchObject({ t: 'ul' });
    expect((b[2] as { items: unknown[] }).items).toHaveLength(2);
    expect(b[4]).toEqual({ t: 'code', v: 'code **not bold**' });
  });
  it('handles empty input', () => expect(parseBlocks('')).toEqual([]));
});

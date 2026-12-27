/**
 * Tiny, safe markup parser for professor-written text (instructions, notes, announcements). No HTML is ever
 * interpreted. Supported: **bold**, *italic* / _italic_, `code`, fenced ``` blocks, `- ` / `* ` / `1. ` lists,
 * `# ` headings (levels 1-3) and [text](https://link) links (http/https/mailto only; bare URLs are linkified).
 */
export type Inline =
  | { t: 'text'; v: string }
  | { t: 'bold'; v: Inline[] }
  | { t: 'italic'; v: Inline[] }
  | { t: 'code'; v: string }
  | { t: 'link'; v: string; href: string };

export type Block =
  | { t: 'p'; v: Inline[] }
  | { t: 'h'; level: 1 | 2 | 3; v: Inline[] }
  | { t: 'ul'; items: Inline[][] }
  | { t: 'ol'; items: Inline[][] }
  | { t: 'code'; v: string };

export function safeHref(raw: string): string | null {
  const s = raw.trim();
  return /^(https?:\/\/|mailto:)[^\s<>"']+$/i.test(s) ? s : null;
}

/** `lead`: the regex captures a leading boundary as group 1 (so no lookbehind is needed); content is group 2. */
const PATTERNS: { re: RegExp; lead?: boolean; make: (m: RegExpExecArray) => Inline | null }[] = [
  { re: /`([^`\n]+)`/, make: (m) => ({ t: 'code', v: m[1] }) },
  { re: /\[([^\]\n]+)\]\(([^)\s]+)\)/, make: (m) => { const href = safeHref(m[2]); return href ? { t: 'link', v: m[1], href } : { t: 'text', v: m[0] }; } },
  { re: /\*\*([^*\n]+)\*\*/, make: (m) => ({ t: 'bold', v: parseInline(m[1]) }) },
  { re: /(^|[\s(])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?=$|[\s).,;:!?])/, lead: true, make: (m) => ({ t: 'italic', v: parseInline(m[2]) }) },
  { re: /(^|[\s(])_([^\s_](?:[^_\n]*[^\s_])?)_(?=$|[\s).,;:!?])/, lead: true, make: (m) => ({ t: 'italic', v: parseInline(m[2]) }) },
  { re: /https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)]/, make: (m) => { const href = safeHref(m[0]); return href ? { t: 'link', v: m[0], href } : null; } },
];

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let rest = src;
  while (rest.length > 0) {
    let best: { idx: number; len: number; node: Inline } | null = null;
    for (const p of PATTERNS) {
      const m = p.re.exec(rest);
      if (!m) continue;
      const node = p.make(m);
      const lead = p.lead ? m[1].length : 0;
      if (node && (best === null || m.index + lead < best.idx)) best = { idx: m.index + lead, len: m[0].length - lead, node };
    }
    if (!best) {
      out.push({ t: 'text', v: rest });
      break;
    }
    if (best.idx > 0) out.push({ t: 'text', v: rest.slice(0, best.idx) });
    out.push(best.node);
    rest = rest.slice(best.idx + best.len);
  }
  return out;
}

export function parseBlocks(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ t: 'p', v: parseInline(para.join('\n')) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      flush();
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++]);
      blocks.push({ t: 'code', v: body.join('\n') });
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      blocks.push({ t: 'h', level: h[1].length as 1 | 2 | 3, v: parseInline(h[2]) });
      continue;
    }
    const ul = /^\s*[-*]\s+(.*)$/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (ul || ol) {
      flush();
      const kind = ul ? 'ul' : 'ol';
      const items: Inline[][] = [];
      let j = i;
      for (; j < lines.length; j++) {
        const m = kind === 'ul' ? /^\s*[-*]\s+(.*)$/.exec(lines[j]) : /^\s*\d+[.)]\s+(.*)$/.exec(lines[j]);
        if (!m) break;
        items.push(parseInline(m[1]));
      }
      blocks.push({ t: kind, items });
      i = j - 1;
      continue;
    }
    if (line.trim() === '') flush();
    else para.push(line);
  }
  flush();
  return blocks;
}

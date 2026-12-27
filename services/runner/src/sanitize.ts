import type { LanguageSpec } from './types.ts';

export const MAX_FILES = 20;
export const MAX_FILE_BYTES = 256 * 1024;
export const MAX_TOTAL_BYTES = 512 * 1024;
export const MAX_DEPTH = 3;

const SEGMENT = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$/;

export type SanitizedFile = { name: string; content: string };
export type SanitizeResult = { ok: true; files: SanitizedFile[] } | { ok: false; error: string };

/** Returns the normalised relative name, or null when it is unsafe. */
export function sanitizeFileName(raw: string): string | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 128) return null;
  if (raw.includes('\0') || raw.includes('\\')) return null;
  if (raw.startsWith('/')) return null;
  const parts = raw.split('/');
  if (parts.length > MAX_DEPTH) return null;
  for (const p of parts) {
    if (p === '.' || p === '..' || !SEGMENT.test(p)) return null;
  }
  return parts.join('/');
}

export function sanitizeFiles(input: unknown): SanitizeResult {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'files_invalid' };
  const entries = Object.entries(input as Record<string, unknown>);
  if (entries.length === 0) return { ok: false, error: 'files_empty' };
  if (entries.length > MAX_FILES) return { ok: false, error: 'too_many_files' };
  const out: SanitizedFile[] = [];
  const seen = new Set<string>();
  const dirs = new Set<string>();
  let total = 0;
  for (const [rawName, content] of entries) {
    const name = sanitizeFileName(rawName);
    if (!name) return { ok: false, error: 'bad_filename' };
    if (typeof content !== 'string') return { ok: false, error: 'files_invalid' };
    const bytes = Buffer.byteLength(content, 'utf8');
    if (bytes > MAX_FILE_BYTES) return { ok: false, error: 'file_too_large' };
    total += bytes;
    if (total > MAX_TOTAL_BYTES) return { ok: false, error: 'files_too_large' };
    const key = name.toLowerCase();
    if (seen.has(key)) return { ok: false, error: 'duplicate_filename' };
    seen.add(key);
    // A path cannot be both a file and a directory.
    const segs = name.split('/');
    for (let i = 1; i < segs.length; i++) dirs.add(segs.slice(0, i).join('/').toLowerCase());
    out.push({ name, content });
  }
  for (const d of dirs) if (seen.has(d)) return { ok: false, error: 'bad_filename' };
  return { ok: true, files: out };
}

/** Picks the entry file: the language default if present, else the only/first source file. */
export function resolveEntry(lang: LanguageSpec, names: string[]): string | null {
  if (names.includes(lang.entry)) return lang.entry;
  const exts = new Set(lang.source_exts.map((e) => e.toLowerCase()));
  const candidates = names.filter((n) => !n.includes('/') && exts.has(n.split('.').pop()!.toLowerCase())).sort();
  return candidates[0] ?? null;
}

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Expands {entry}, {main} (entry without extension) and {sources}. Names are sanitised, quoting is defensive. */
export function expandCommand(cmd: string, lang: LanguageSpec, entry: string, names: string[]): string {
  const exts = new Set(lang.source_exts.map((e) => e.toLowerCase()));
  const sources = names
    .filter((n) => exts.has(n.split('.').pop()!.toLowerCase()))
    .sort((a, b) => (a === entry ? -1 : b === entry ? 1 : a.localeCompare(b)));
  const main = entry.replace(/\.[^./]+$/, '');
  return cmd
    .replaceAll('{sources}', sources.map(q).join(' '))
    .replaceAll('{entry}', q(entry))
    .replaceAll('{main}', q(main));
}

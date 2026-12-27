import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import type { LanguageSpec } from './types.ts';

export type LanguageMap = Record<string, LanguageSpec>;

export function loadLanguages(file?: string): LanguageMap {
  const p = file || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'languages.json');
  const raw = JSON.parse(readFileSync(p, 'utf8')) as LanguageMap;
  for (const [id, l] of Object.entries(raw)) {
    if (!/^[a-z][a-z0-9_]{0,20}$/.test(id)) throw new Error(`bad language id ${id}`);
    if (!l.image || !l.run || !l.entry || !l.ext || !Array.isArray(l.source_exts)) throw new Error(`incomplete language ${id}`);
    if (/\s/.test(l.image)) throw new Error(`bad image for ${id}`);
  }
  return raw;
}

export const publicLanguages = (m: LanguageMap) =>
  Object.entries(m).map(([id, l]) => ({ id, label: l.label, version: l.version, ext: l.ext, entry: l.entry, compiled: l.compile !== null }));

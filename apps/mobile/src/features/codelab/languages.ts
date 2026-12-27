/** Language helpers for the code lab (pure). Entry file names mirror services/runner/languages.json. */
import { FILE_NAME_RE, MAX_FILES } from './editor-src/protocol';

export type LangInfo = { entry: string; exts: string[]; mode: string; hello: string };

export const LANGS: Record<string, LangInfo> = {
  python: { entry: 'main.py', exts: ['py'], mode: 'python', hello: 'print("Hello, world")\n' },
  c: { entry: 'main.c', exts: ['c', 'h'], mode: 'c', hello: '#include <stdio.h>\n\nint main(void) {\n    printf("Hello, world\\n");\n    return 0;\n}\n' },
  cpp: { entry: 'main.cpp', exts: ['cpp', 'cc', 'h', 'hpp'], mode: 'cpp', hello: '#include <iostream>\n\nint main() {\n    std::cout << "Hello, world\\n";\n    return 0;\n}\n' },
  java: { entry: 'Main.java', exts: ['java'], mode: 'java', hello: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, world");\n    }\n}\n' },
  javascript: { entry: 'main.js', exts: ['js'], mode: 'javascript', hello: 'console.log("Hello, world");\n' },
  typescript: { entry: 'main.ts', exts: ['ts'], mode: 'typescript', hello: 'console.log("Hello, world");\n' },
  go: { entry: 'main.go', exts: ['go'], mode: 'go', hello: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Hello, world")\n}\n' },
  rust: { entry: 'main.rs', exts: ['rs'], mode: 'rust', hello: 'fn main() {\n    println!("Hello, world");\n}\n' },
  kotlin: { entry: 'Main.kt', exts: ['kt'], mode: 'kotlin', hello: 'fun main() {\n    println("Hello, world")\n}\n' },
  csharp: { entry: 'Main.cs', exts: ['cs'], mode: 'csharp', hello: 'using System;\n\nclass Program {\n    static void Main() {\n        Console.WriteLine("Hello, world");\n    }\n}\n' },
  ruby: { entry: 'main.rb', exts: ['rb'], mode: 'ruby', hello: 'puts "Hello, world"\n' },
  php: { entry: 'main.php', exts: ['php'], mode: 'php', hello: '<?php\necho "Hello, world\\n";\n' },
  r: { entry: 'main.R', exts: ['R', 'r'], mode: 'r', hello: 'cat("Hello, world\\n")\n' },
  sql: { entry: 'main.sql', exts: ['sql'], mode: 'sql', hello: "SELECT 'Hello, world';\n" },
  bash: { entry: 'main.sh', exts: ['sh'], mode: 'shell', hello: '#!/usr/bin/env bash\necho "Hello, world"\n' },
  haskell: { entry: 'Main.hs', exts: ['hs'], mode: 'haskell', hello: 'main :: IO ()\nmain = putStrLn "Hello, world"\n' },
  lua: { entry: 'main.lua', exts: ['lua'], mode: 'lua', hello: 'print("Hello, world")\n' },
  dart: { entry: 'main.dart', exts: ['dart'], mode: 'dart', hello: 'void main() {\n  print("Hello, world");\n}\n' },
  scala: { entry: 'Main.scala', exts: ['scala'], mode: 'scala', hello: '@main def main(): Unit =\n  println("Hello, world")\n' },
  perl: { entry: 'main.pl', exts: ['pl'], mode: 'perl', hello: 'print "Hello, world\\n";\n' },
};

export const langInfo = (id: string): LangInfo => LANGS[id] ?? { entry: 'main.txt', exts: ['txt'], mode: 'plain', hello: '' };

/** CodeMirror mode for a language id, preferring the server's `editor_mode`. */
export const editorModeFor = (id: string, serverMode?: string | null): string => serverMode || langInfo(id).mode;

export type LangOption = { id: string; label: string; version: string; mode: string };

/** Languages a student may use: the assignment's list (empty = all) intersected with the server's enabled languages. */
export function allowedLanguages(assignmentLanguages: string[] | undefined | null, available: { id: string; label: string; version: string; editor_mode: string }[]): LangOption[] {
  const allow = assignmentLanguages && assignmentLanguages.length ? new Set(assignmentLanguages) : null;
  return available.filter((l) => !allow || allow.has(l.id)).map((l) => ({ id: l.id, label: l.label, version: l.version, mode: l.editor_mode }));
}

/** Does a file name look like a source file of the language (used to warn, never to block)? */
export function fitsLanguage(name: string, id: string): boolean {
  const ext = name.includes('.') ? name.split('.').pop()! : '';
  const info = langInfo(id);
  return info.exts.some((e) => e.toLowerCase() === ext.toLowerCase());
}

export type NameCheck = { ok: true } | { ok: false; reason: string };

/** Validate a new (or renamed) file name against the server rules (same regex as turnin-code). */
export function validateFileName(name: string, existing: string[], opts: { renaming?: string } = {}): NameCheck {
  const n = name.trim();
  if (!n) return { ok: false, reason: 'Enter a file name.' };
  if (n.length > 130) return { ok: false, reason: 'That name is too long.' };
  if (!FILE_NAME_RE.test(n)) return { ok: false, reason: 'Use letters, digits, dot, dash and underscore, up to 3 folders deep.' };
  if (n.split('/').some((p) => p === '.' || p === '..' || p.startsWith('.'))) return { ok: false, reason: 'Names cannot start with a dot.' };
  const others = existing.filter((e) => e !== opts.renaming);
  if (others.some((e) => e.toLowerCase() === n.toLowerCase())) return { ok: false, reason: 'A file with that name already exists.' };
  // a name may not be both a file and a folder
  if (others.some((e) => e.startsWith(n + '/') || n.startsWith(e + '/'))) return { ok: false, reason: 'A file and a folder cannot share a name.' };
  if (!opts.renaming && existing.length >= MAX_FILES) return { ok: false, reason: `At most ${MAX_FILES} files per submission.` };
  return { ok: true };
}

/** Make sure the files for a language include its entry file; returns files unchanged when it is there. */
export function ensureEntry(files: Record<string, string>, id: string): Record<string, string> {
  if (Object.keys(files).length > 0) return files;
  const info = langInfo(id);
  return { [info.entry]: info.hello };
}

export const totalChars = (files: Record<string, string>): number => Object.values(files).reduce((a, c) => a + c.length, 0);
export const totalBytes = (files: Record<string, string>): number => {
  let n = 0;
  for (const c of Object.values(files)) {
    for (let i = 0; i < c.length; i++) {
      const code = c.charCodeAt(i);
      n += code < 0x80 ? 1 : code < 0x800 ? 2 : code >= 0xd800 && code <= 0xdbff ? (i++, 4) : 3;
    }
  }
  return n;
};
export const MAX_CODE_BYTES = 256 * 1024;

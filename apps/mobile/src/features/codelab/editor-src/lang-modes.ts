/** CodeMirror language support per `languages.editor_mode`. Bundled into the editor document only. */
import { cpp } from '@codemirror/lang-cpp';
import { go } from '@codemirror/lang-go';
import { java } from '@codemirror/lang-java';
import { javascript } from '@codemirror/lang-javascript';
import { php } from '@codemirror/lang-php';
import { python } from '@codemirror/lang-python';
import { rust } from '@codemirror/lang-rust';
import { sql } from '@codemirror/lang-sql';
import { StreamLanguage, type LanguageSupport } from '@codemirror/language';
import { csharp, dart, kotlin, scala } from '@codemirror/legacy-modes/mode/clike';
import { haskell } from '@codemirror/legacy-modes/mode/haskell';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { perl } from '@codemirror/legacy-modes/mode/perl';
import { r } from '@codemirror/legacy-modes/mode/r';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import type { Extension } from '@codemirror/state';

const legacy = (parser: Parameters<typeof StreamLanguage.define>[0]): Extension => StreamLanguage.define(parser);

/** Returns the language extension for an editor mode; unknown modes are plain text. */
export function languageFor(mode: string): Extension {
  switch (mode) {
    case 'python':
      return python();
    case 'c':
    case 'cpp':
      return cpp();
    case 'java':
      return java();
    case 'javascript':
      return javascript();
    case 'typescript':
      return javascript({ typescript: true });
    case 'go':
      return go();
    case 'rust':
      return rust();
    case 'sql':
      return sql();
    case 'php':
      return php() as LanguageSupport;
    case 'kotlin':
      return legacy(kotlin);
    case 'csharp':
      return legacy(csharp);
    case 'dart':
      return legacy(dart);
    case 'scala':
      return legacy(scala);
    case 'ruby':
      return legacy(ruby);
    case 'r':
      return legacy(r);
    case 'shell':
    case 'bash':
      return legacy(shell);
    case 'haskell':
      return legacy(haskell);
    case 'lua':
      return legacy(lua);
    case 'perl':
      return legacy(perl);
    default:
      return [];
  }
}

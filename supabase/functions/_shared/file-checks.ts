import { constants, inflateRawSync } from 'node:zlib';

/**
 * Upload validation: extension allowlist, magic bytes, dangerous content.
 * Pure: takes the bytes, returns a verdict. The edge function downloads the object and calls checkFile().
 */

export type FileKind = 'pdf' | 'image' | 'svg' | 'office' | 'zip' | 'text' | 'code';

export interface FileSpec {
  kind: FileKind;
  mime: string;
}

const code = (): FileSpec => ({ kind: 'code', mime: 'text/plain' });

export const ALLOWED_EXTENSIONS: Record<string, FileSpec> = {
  pdf: { kind: 'pdf', mime: 'application/pdf' },
  png: { kind: 'image', mime: 'image/png' },
  jpg: { kind: 'image', mime: 'image/jpeg' },
  jpeg: { kind: 'image', mime: 'image/jpeg' },
  gif: { kind: 'image', mime: 'image/gif' },
  webp: { kind: 'image', mime: 'image/webp' },
  svg: { kind: 'svg', mime: 'image/svg+xml' },
  zip: { kind: 'zip', mime: 'application/zip' },
  docx: { kind: 'office', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  xlsx: { kind: 'office', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  pptx: { kind: 'office', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  txt: { kind: 'text', mime: 'text/plain' },
  md: { kind: 'text', mime: 'text/markdown' },
  csv: { kind: 'text', mime: 'text/csv' },
  // source code (plain text; never executed by Turnin outside the sandboxed runner)
  py: code(), c: code(), h: code(), cpp: code(), cc: code(), cxx: code(), hpp: code(), java: code(), js: code(), mjs: code(),
  ts: code(), go: code(), rs: code(), kt: code(), cs: code(), rb: code(), php: code(), r: code(), sql: code(), sh: code(),
  hs: code(), lua: code(), dart: code(), scala: code(), pl: code(), json: code(), xml: code(), html: code(), css: code(),
  ipynb: code(), m: code(), swift: code(), tex: code(),
};

/** Extensions refused outright (also when they hide inside an archive or behind a double extension). */
export const BLOCKED_EXTENSIONS = new Set([
  'exe', 'dll', 'sys', 'scr', 'com', 'pif', 'msi', 'msp', 'bat', 'cmd', 'ps1', 'psm1', 'vbs', 'vbe', 'jse', 'wsf', 'wsh', 'hta',
  'lnk', 'reg', 'inf', 'cpl', 'gadget', 'jar', 'war', 'class', 'apk', 'ipa', 'app', 'dmg', 'pkg', 'deb', 'rpm', 'iso', 'img',
  'docm', 'xlsm', 'pptm', 'dotm', 'xltm', 'potm', 'ppam', 'xlam', 'xlsb', 'doc', 'xls', 'ppt', 'rtf', 'swf', 'so', 'dylib', 'bin',
  'elf', 'out', 'appimage', 'command', 'workflow', 'scpt', 'url', 'chm', 'jnlp', 'xpi', 'crx', 'vb', 'ws', 'msc', 'mht', 'mhtml',
]);

export const DEFAULT_MAX_BYTES = 25 * 1024 * 1024;
const ZIP_MAX_ENTRIES = 1000;
const ZIP_MAX_UNCOMPRESSED = 200 * 1024 * 1024;
const ZIP_MAX_RATIO = 100;
const ZIP_MAX_DEPTH = 2;
const NESTED_MAX_BYTES = 8 * 1024 * 1024;
const XML_SCAN_MAX = 8 * 1024 * 1024;

export type FileCheckResult =
  | { ok: true; ext: string; kind: FileKind; mime: string }
  | { ok: false; code: string; reason: string };

const fail = (code: string, reason: string): FileCheckResult => ({ ok: false, code, reason });

export function extensionOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i + 1).toLowerCase();
}

const startsWith = (b: Uint8Array, sig: number[], at = 0) => b.length >= at + sig.length && sig.every((v, i) => b[at + i] === v);
const ascii = (b: Uint8Array, from: number, to: number) => {
  let s = '';
  for (let i = from; i < Math.min(to, b.length); i++) s += String.fromCharCode(b[i]!);
  return s;
};
const latin1 = (b: Uint8Array) => {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < b.length; i += CH) s += String.fromCharCode.apply(null, b.subarray(i, i + CH) as unknown as number[]);
  return s;
};

/** Executable / archive signatures that must never be inside an allowed upload (checked on the first bytes). */
function executableSignature(b: Uint8Array): string | null {
  if (startsWith(b, [0x4d, 0x5a])) return 'windows_executable';
  if (startsWith(b, [0x7f, 0x45, 0x4c, 0x46])) return 'elf_executable';
  if (startsWith(b, [0xcf, 0xfa, 0xed, 0xfe]) || startsWith(b, [0xce, 0xfa, 0xed, 0xfe]) || startsWith(b, [0xfe, 0xed, 0xfa, 0xce]) || startsWith(b, [0xfe, 0xed, 0xfa, 0xcf]))
    return 'macho_executable';
  if (startsWith(b, [0xca, 0xfe, 0xba, 0xbe])) return 'java_class_or_universal_binary';
  if (startsWith(b, [0x64, 0x65, 0x78, 0x0a])) return 'android_dex';
  if (startsWith(b, [0xd0, 0xcf, 0x11, 0xe0])) return 'legacy_office_ole';
  if (startsWith(b, [0x52, 0x61, 0x72, 0x21])) return 'rar_archive';
  if (startsWith(b, [0x37, 0x7a, 0xbc, 0xaf])) return 'sevenzip_archive';
  if (startsWith(b, [0x1f, 0x8b])) return 'gzip_archive';
  return null;
}

/** A recognised container/executable signature found *inside* an image/text body means a polyglot. */
function polyglotMarker(b: Uint8Array, from: number): string | null {
  const s = latin1(b.subarray(from));
  if (/<\?php/i.test(s)) return 'php_code';
  if (/<script[\s>]/i.test(s)) return 'script_tag';
  if (/<html[\s>]/i.test(s) || /<!doctype html/i.test(s)) return 'html_document';
  if (/%PDF-1\./.test(s)) return 'embedded_pdf';
  if (/PK\x03\x04/.test(s)) return 'embedded_zip';
  if (/MZ[\x00-\xff]{58}PE\x00\x00/.test(s)) return 'embedded_executable';
  if (/\x7fELF[\x01\x02]/.test(s)) return 'embedded_executable';
  return null;
}

// ---------------------------------------------------------------- text helpers

function decodeText(b: Uint8Array): string | null {
  try {
    if (b.length >= 2 && ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff))) {
      return new TextDecoder(b[0] === 0xff ? 'utf-16le' : 'utf-16be', { fatal: true }).decode(b);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return null;
  }
}

function isPlainText(b: Uint8Array): boolean {
  const isUtf16 = b.length >= 2 && ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff));
  if (!isUtf16) {
    for (let i = 0; i < b.length; i++) {
      const v = b[i]!;
      if (v === 0 || (v < 32 && v !== 9 && v !== 10 && v !== 13 && v !== 12 && v !== 27)) return false;
    }
  }
  const t = decodeText(b);
  if (t === null) return false;
  return !/[\u0000-\u0008\u000e-\u001a\u001c-\u001f]/.test(t);
}

function svgProblem(text: string): string | null {
  const t = text.replace(/<!--[\s\S]*?-->/g, '');
  if (/<script[\s>\/]/i.test(t)) return 'svg_script';
  if (/\son[a-z]+\s*=/i.test(t)) return 'svg_event_handler';
  if (/javascript\s*:/i.test(t) || /data\s*:\s*text\/html/i.test(t)) return 'svg_javascript_url';
  if (/<foreignObject/i.test(t)) return 'svg_foreign_object';
  if (/<!ENTITY/i.test(t) || /<!DOCTYPE[^>]*\[/i.test(t)) return 'svg_entity';
  if (/<(iframe|embed|object|use|image)[^>]+(?:xlink:)?href\s*=\s*["']\s*(?:https?:)?\/\//i.test(t)) return 'svg_external_reference';
  if (/<\?xml-stylesheet/i.test(t) || /@import/i.test(t)) return 'svg_external_reference';
  return null;
}

// ---------------------------------------------------------------- PDF

/** Decodes PDF name escapes (/Java#53cript -> /JavaScript) so obfuscation does not defeat the scan. */
const decodePdfNames = (s: string) => s.replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

export function pdfProblem(b: Uint8Array): string | null {
  const s = decodePdfNames(latin1(b));
  const rules: [RegExp, string][] = [
    [/\/JavaScript\b/, 'pdf_javascript'],
    [/\/JS\b/, 'pdf_javascript'],
    [/\/Launch\b/, 'pdf_launch_action'],
    [/\/OpenAction\b/, 'pdf_open_action'],
    [/\/AA\b/, 'pdf_additional_actions'],
    [/\/EmbeddedFiles?\b/, 'pdf_embedded_file'],
    [/\/RichMedia\b/, 'pdf_rich_media'],
    [/\/XFA\b/, 'pdf_xfa_form'],
    [/\/SubmitForm\b/, 'pdf_submit_form'],
    [/\/ImportData\b/, 'pdf_import_data'],
    [/\/GoToE\b/, 'pdf_goto_embedded'],
    [/\/GoToR\b/, 'pdf_goto_remote'],
    [/\/URI\s*\(\s*(?:file|javascript):/i, 'pdf_dangerous_uri'],
  ];
  for (const [re, code] of rules) if (re.test(s)) return code;
  return null;
}

// ---------------------------------------------------------------- ZIP

export interface ZipEntry {
  name: string;
  method: number;
  flags: number;
  compressed: number;
  size: number;
  localOffset: number;
}

const u16 = (b: Uint8Array, o: number) => b[o]! | (b[o + 1]! << 8);
const u32 = (b: Uint8Array, o: number) => (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0;

/** Reads the central directory. Returns null when the archive is malformed. */
export function readZipEntries(b: Uint8Array): ZipEntry[] | null {
  if (b.length < 22) return null;
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const total = u16(b, eocd + 10);
  const cdSize = u32(b, eocd + 12);
  const cdOffset = u32(b, eocd + 16);
  if (total === 0xffff || cdOffset === 0xffffffff || cdOffset + cdSize > eocd) return total === 0 && cdSize === 0 ? [] : null;
  const out: ZipEntry[] = [];
  let p = cdOffset;
  for (let n = 0; n < total; n++) {
    if (p + 46 > b.length || u32(b, p) !== 0x02014b50) return null;
    const flags = u16(b, p + 8);
    const method = u16(b, p + 10);
    const compressed = u32(b, p + 20);
    const size = u32(b, p + 24);
    const nameLen = u16(b, p + 28);
    const extraLen = u16(b, p + 30);
    const commentLen = u16(b, p + 32);
    const localOffset = u32(b, p + 42);
    if (p + 46 + nameLen > b.length) return null;
    const nameBytes = b.subarray(p + 46, p + 46 + nameLen);
    const name = flags & 0x800 ? new TextDecoder().decode(nameBytes) : latin1(nameBytes);
    out.push({ name, method, flags, compressed, size, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** Inflates one entry (stored or deflate) with a hard output cap. Returns null on failure. */
export function readZipEntry(b: Uint8Array, e: ZipEntry, maxBytes: number): Uint8Array | null {
  const o = e.localOffset;
  if (o + 30 > b.length || u32(b, o) !== 0x04034b50) return null;
  const start = o + 30 + u16(b, o + 26) + u16(b, o + 28);
  const data = b.subarray(start, start + e.compressed);
  if (e.method === 0) return data.length <= maxBytes ? data : null;
  if (e.method === 8) {
    try {
      return new Uint8Array(inflateRawSync(data, { maxOutputLength: maxBytes }));
    } catch {
      return null;
    }
  }
  return null;
}

/** First bytes of an entry without inflating all of it (partial inflate of the first compressed block). */
function readZipHead(b: Uint8Array, e: ZipEntry): Uint8Array | null {
  const o = e.localOffset;
  if (o + 30 > b.length || u32(b, o) !== 0x04034b50) return null;
  const start = o + 30 + u16(b, o + 26) + u16(b, o + 28);
  const data = b.subarray(start, start + Math.min(e.compressed, 512));
  if (e.method === 0) return data.subarray(0, 16);
  try {
    return new Uint8Array(inflateRawSync(data, { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: 1 << 20 })).subarray(0, 16);
  } catch {
    return null;
  }
}

const OFFICE_MAIN: Record<string, string> = { docx: 'word/document.xml', xlsx: 'xl/workbook.xml', pptx: 'ppt/presentation.xml' };

function entryNameProblem(name: string): string | null {
  if (name.includes('\0')) return 'zip_bad_entry_name';
  if (name.startsWith('/') || name.includes('\\') || /^[a-zA-Z]:/.test(name) || name.split('/').includes('..')) return 'zip_path_traversal';
  const segs = name.toLowerCase().split('/').pop()!.split('.');
  for (const part of segs.slice(1)) if (BLOCKED_EXTENSIONS.has(part)) return 'zip_blocked_file';
  return null;
}

function checkZip(b: Uint8Array, ext: string, depth: number, kind: FileKind): FileCheckResult | null {
  if (!(startsWith(b, [0x50, 0x4b, 0x03, 0x04]) || startsWith(b, [0x50, 0x4b, 0x05, 0x06]))) return fail('bad_magic', 'File content does not match its extension');
  const entries = readZipEntries(b);
  if (!entries) return fail('zip_malformed', 'The archive is damaged or malformed');
  if (entries.length > ZIP_MAX_ENTRIES) return fail('zip_too_many_entries', 'The archive contains too many files');
  let totalSize = 0;
  let totalCompressed = 0;
  for (const e of entries) {
    if (e.flags & 1) return fail('zip_encrypted', 'Encrypted archives are not accepted');
    const np = entryNameProblem(e.name);
    if (np) return fail(np, 'The archive contains a disallowed file');
    if (e.method !== 0 && e.method !== 8) return fail('zip_unsupported_method', 'Unsupported compression method');
    if (e.size > ZIP_MAX_UNCOMPRESSED) return fail('zip_bomb', 'The archive expands to an unreasonable size');
    if (e.compressed > 0 && e.size / e.compressed > ZIP_MAX_RATIO && e.size > 1024 * 1024) return fail('zip_bomb', 'The archive has a suspicious compression ratio');
    totalSize += e.size;
    totalCompressed += e.compressed;
    if (totalSize > ZIP_MAX_UNCOMPRESSED) return fail('zip_bomb', 'The archive expands to an unreasonable size');
    const en = e.name.toLowerCase();
    const nestedArchive = /\.(zip|jar|7z|rar|gz|tgz|tar|bz2|xz)$/.test(en);
    if (nestedArchive) {
      if (/\.(7z|rar|gz|tgz|tar|bz2|xz|jar)$/.test(en)) return fail('zip_nested_archive', 'Nested archives are not accepted');
      if (depth + 1 > ZIP_MAX_DEPTH) return fail('zip_too_deep', 'The archive is nested too deeply');
      if (kind === 'zip') {
        if (e.size > NESTED_MAX_BYTES) return fail('zip_bomb', 'Nested archive is too large to verify');
        const inner = readZipEntry(b, e, NESTED_MAX_BYTES);
        if (!inner) return fail('zip_malformed', 'A nested archive could not be verified');
        const r = checkZip(inner, 'zip', depth + 1, 'zip');
        if (r && !r.ok) return r;
      }
    }
    // content sniffing: executables disguised under harmless member names
    if (kind === 'zip' && e.size > 4 && !nestedArchive && !en.endsWith('/')) {
      const head = readZipHead(b, e);
      if (head && executableSignature(head)) return fail('zip_executable_member', 'The archive contains an executable file');
    }
  }
  if (totalCompressed > 0 && totalSize / totalCompressed > ZIP_MAX_RATIO && totalSize > 10 * 1024 * 1024) return fail('zip_bomb', 'The archive has a suspicious compression ratio');

  if (kind === 'office') {
    const names = new Set(entries.map((e) => e.name));
    if (!names.has('[Content_Types].xml')) return fail('office_malformed', 'Not a valid Office document');
    const main = OFFICE_MAIN[ext];
    if (main && !names.has(main)) return fail('office_type_mismatch', 'File content does not match its extension');
    for (const e of entries) {
      const n = e.name.toLowerCase();
      if (/(^|\/)vbaproject\.bin$/.test(n) || /(^|\/)vbadata\.xml$/.test(n) || n.includes('/macros/')) return fail('office_macro', 'Documents with macros are not accepted');
      if (n.startsWith('word/activex/') || n.startsWith('xl/activex/') || n.startsWith('ppt/activex/')) return fail('office_activex', 'Documents with ActiveX controls are not accepted');
      if (/\/embeddings\//.test(n) && !/\.(xlsx|docx|pptx|csv|txt|png|jpg|jpeg)$/.test(n)) return fail('office_embedded_object', 'Documents with embedded objects are not accepted');
      if (n.endsWith('.rels') || n === '[content_types].xml' || n === main) {
        const data = readZipEntry(b, e, XML_SCAN_MAX);
        if (!data) {
          if (n.endsWith('.rels') || n === '[content_types].xml') return fail('office_malformed', 'Not a valid Office document');
          continue;
        }
        const xml = latin1(data);
        if (/macroEnabled/i.test(xml)) return fail('office_macro', 'Documents with macros are not accepted');
        if (n.endsWith('.rels') && /TargetMode\s*=\s*"External"/i.test(xml) && /(attachedTemplate|oleObject|frame|externalLinkPath|vmlDrawing|subDocument)/i.test(xml))
          return fail('office_external_template', 'Documents that load external content are not accepted');
        if (n === main && /(DDEAUTO|\bDDE\b)/.test(xml)) return fail('office_dde', 'Documents using DDE fields are not accepted');
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------- images

function checkImage(ext: string, b: Uint8Array): FileCheckResult | null {
  let magicOk = false;
  if (ext === 'png') {
    magicOk = startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (magicOk) {
      // nothing may follow the IEND chunk (classic payload-appending polyglot)
      const iend = latin1(b).lastIndexOf('IEND');
      if (iend < 0 || b.length - (iend + 8) > 0) return fail('image_trailing_data', 'The image has extra data appended');
    }
  } else if (ext === 'jpg' || ext === 'jpeg') {
    magicOk = startsWith(b, [0xff, 0xd8, 0xff]);
  } else if (ext === 'gif') {
    const h = ascii(b, 0, 6);
    magicOk = h === 'GIF87a' || h === 'GIF89a';
    if (magicOk && b[b.length - 1] !== 0x3b) return fail('image_trailing_data', 'The image has extra data appended');
  } else if (ext === 'webp') {
    magicOk = ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP';
  }
  if (!magicOk) return fail('bad_magic', 'File content does not match its extension');
  const p = polyglotMarker(b, 4);
  if (p) return fail('polyglot', `The image contains hidden ${p.replace(/_/g, ' ')}`);
  return null;
}

// ---------------------------------------------------------------- main

export interface CheckOptions {
  name: string;
  bytes: Uint8Array;
  maxBytes?: number;
  /** Per-assignment allowlist (lower-case, no dot). Intersected with the global allowlist. */
  allowedExt?: string[];
}

export function checkFile(opts: CheckOptions): FileCheckResult {
  const { name, bytes } = opts;
  const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES;
  if (!name || name.length > 200 || /[\/\\\0]/.test(name) || /[\u202a-\u202e\u2066-\u2069\u200b-\u200f\u0000-\u001f]/.test(name)) return fail('bad_filename', 'The file name is not valid');
  if (bytes.length === 0) return fail('empty_file', 'The file is empty');
  if (bytes.length > maxBytes) return fail('too_large', `The file is larger than ${Math.round(maxBytes / 1048576)} MB`);

  const parts = name.toLowerCase().split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1]! : '';
  for (const p of parts.slice(1)) if (BLOCKED_EXTENSIONS.has(p)) return fail('extension_blocked', 'This file type is not allowed');
  const spec = ALLOWED_EXTENSIONS[ext];
  if (!spec) return fail('extension_not_allowed', 'This file type is not allowed');
  if (opts.allowedExt && !opts.allowedExt.map((e) => e.toLowerCase().replace(/^\./, '')).includes(ext)) return fail('extension_not_allowed', 'This file type is not allowed for this assignment');

  const head = bytes.subarray(0, 16);
  const sig = executableSignature(head);
  // docx/xlsx/pptx/zip legitimately start with PK (not in the list); legacy OLE, ELF, PE, Mach-O, class files never are.
  if (sig) return fail('executable_content', 'Executable content is not allowed');

  switch (spec.kind) {
    case 'pdf': {
      if (ascii(bytes, 0, 5) !== '%PDF-') return fail('bad_magic', 'File content does not match its extension');
      const p = pdfProblem(bytes);
      if (p) return fail(p, 'The PDF contains active content (scripts or launch actions)');
      return { ok: true, ext, kind: spec.kind, mime: spec.mime };
    }
    case 'image': {
      const r = checkImage(ext, bytes);
      return r ?? { ok: true, ext, kind: spec.kind, mime: spec.mime };
    }
    case 'svg': {
      if (!isPlainText(bytes)) return fail('bad_magic', 'File content does not match its extension');
      const text = decodeText(bytes)!;
      if (!/<svg[\s>]/i.test(text)) return fail('bad_magic', 'File content does not match its extension');
      const p = svgProblem(text);
      return p ? fail(p, 'The SVG contains active or external content') : { ok: true, ext, kind: spec.kind, mime: spec.mime };
    }
    case 'zip':
    case 'office': {
      const r = checkZip(bytes, ext, 0, spec.kind);
      return r ?? { ok: true, ext, kind: spec.kind, mime: spec.mime };
    }
    case 'text':
    case 'code': {
      if (!isPlainText(bytes)) return fail('not_text', 'The file is binary, not text');
      const text = decodeText(bytes)!;
      // Text-only formats still must not smuggle an SVG/HTML with scripts or Office/PDF payloads.
      if (spec.kind === 'text') {
        if (/<svg[\s>]/i.test(text)) {
          const p = svgProblem(text);
          if (p) return fail(p, 'The file contains active content');
        }
        if (/<script[\s>]/i.test(text) && ext !== 'md') return fail('script_tag', 'The file contains active content');
      }
      if (ext === 'ipynb' && !/^\s*\{/.test(text)) return fail('bad_magic', 'File content does not match its extension');
      return { ok: true, ext, kind: spec.kind, mime: spec.mime };
    }
  }
}

export const mimeFor = (name: string): string | null => ALLOWED_EXTENSIONS[extensionOf(name)]?.mime ?? null;

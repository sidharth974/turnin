import test from 'node:test';
import assert from 'node:assert/strict';
import { expandCommand, MAX_FILE_BYTES, MAX_FILES, resolveEntry, sanitizeFileName, sanitizeFiles } from '../../src/sanitize.ts';
import { loadLanguages } from '../../src/languages.ts';

const langs = loadLanguages();

test('good file names pass', () => {
  for (const n of ['main.py', 'Main.java', 'src/util.c', 'a-b_c.1.txt']) assert.equal(sanitizeFileName(n), n);
});
test('path traversal and odd names are rejected', () => {
  for (const n of ['../x', 'a/../../x', '/etc/passwd', '..', '.', '.hidden', 'a//b', 'a\\b', 'x\0y', 'a b.py', 'x;rm.py', '$(id).py', 'a/b/c/d.py', '', 'é.py', 'a'.repeat(200)])
    assert.equal(sanitizeFileName(n), null, JSON.stringify(n));
});
test('sanitizeFiles enforces shape and limits', () => {
  assert.equal(sanitizeFiles(null).ok, false);
  assert.equal(sanitizeFiles([]).ok, false);
  assert.deepEqual(sanitizeFiles({}), { ok: false, error: 'files_empty' });
  assert.deepEqual(sanitizeFiles({ 'a.py': 1 }), { ok: false, error: 'files_invalid' });
  assert.deepEqual(sanitizeFiles({ '../a.py': 'x' }), { ok: false, error: 'bad_filename' });
  assert.deepEqual(sanitizeFiles({ 'a.py': 'x'.repeat(MAX_FILE_BYTES + 1) }), { ok: false, error: 'file_too_large' });
  const many = Object.fromEntries(Array.from({ length: MAX_FILES + 1 }, (_, i) => [`f${i}.py`, 'x']));
  assert.deepEqual(sanitizeFiles(many), { ok: false, error: 'too_many_files' });
  const total = Object.fromEntries(Array.from({ length: 3 }, (_, i) => [`f${i}.py`, 'x'.repeat(MAX_FILE_BYTES)]));
  assert.deepEqual(sanitizeFiles(total), { ok: false, error: 'files_too_large' });
});
test('case-insensitive duplicates and file/dir clashes rejected', () => {
  assert.deepEqual(sanitizeFiles({ 'A.py': 'x', 'a.py': 'y' }), { ok: false, error: 'duplicate_filename' });
  assert.deepEqual(sanitizeFiles({ lib: 'x', 'lib/a.py': 'y' }), { ok: false, error: 'bad_filename' });
});
test('multi-byte size is measured in bytes', () => {
  assert.deepEqual(sanitizeFiles({ 'a.py': '€'.repeat(MAX_FILE_BYTES / 3 + 10) }), { ok: false, error: 'file_too_large' });
});
test('resolveEntry prefers the language entry then the first source', () => {
  assert.equal(resolveEntry(langs.python!, ['main.py', 'util.py']), 'main.py');
  assert.equal(resolveEntry(langs.python!, ['solution.py']), 'solution.py');
  assert.equal(resolveEntry(langs.python!, ['notes.txt']), null);
  assert.equal(resolveEntry(langs.java!, ['Foo.java', 'Bar.java']), 'Bar.java');
});
test('expandCommand substitutes quoted placeholders', () => {
  assert.equal(expandCommand(langs.c!.compile!, langs.c!, 'main.c', ['util.c', 'main.c', 'util.h']), "gcc -std=gnu17 -O2 -pipe -Wall -o main 'main.c' 'util.c' -lm");
  assert.equal(expandCommand(langs.java!.run, langs.java!, 'Main.java', ['Main.java']), "java -XX:+UseSerialGC -XX:MaxRAMPercentage=70 -Xss16m -cp . 'Main'");
});
test('languages.json covers every required language and is well formed', () => {
  const need = 'python c cpp java javascript typescript go rust kotlin csharp ruby php r sql bash haskell lua dart scala perl'.split(' ');
  for (const id of need) {
    const l = langs[id];
    assert.ok(l, id);
    assert.ok(l.entry.endsWith('.' + l.ext), `${id} entry ext`);
    assert.ok(/:[\w.-]+$/.test(l.image), `${id} image must be tagged`);
    assert.ok(!l.image.endsWith(':latest'));
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCohort, buildStarter, comparePair, concatFiles, makeDoc, tokenizeCode, tokenizeText } from '../similarity.ts';

const PY_A = `# Library management
import sys

def load_books(path):
    books = []
    with open(path) as f:
        for line in f:
            title, author, year = line.strip().split(",")
            books.append({"title": title, "author": author, "year": int(year)})
    return books

def sort_books(books, key):
    n = len(books)
    for i in range(n):
        for j in range(0, n - i - 1):
            if books[j][key] > books[j + 1][key]:
                books[j], books[j + 1] = books[j + 1], books[j]
    return books

def search(books, term):
    result = []
    for b in books:
        if term.lower() in b["title"].lower():
            result.append(b)
    return result

def main():
    books = load_books(sys.argv[1])
    books = sort_books(books, "year")
    for b in search(books, "python"):
        print(b["title"], b["year"])

main()
`;

// same program: every identifier renamed, comments rewritten, whitespace changed, string literals changed
const PY_A_RENAMED = `import sys   # imports

def read_catalog(filename):
    catalog = []
    with open(filename) as handle:
        for row in handle:
            name, writer, yr = row.strip().split(";")
            catalog.append({"name": name, "writer": writer, "yr": int(yr)})
    return catalog


def bubble(catalog, field):
    size = len(catalog)
    for x in range(size):
        for y in range(0, size - x - 1):
            if catalog[y][field] > catalog[y + 1][field]:
                catalog[y], catalog[y + 1] = catalog[y + 1], catalog[y]
    return catalog

def find(catalog, query):
    hits = []
    for item in catalog:
        if query.lower() in item["name"].lower():
            hits.append(item)
    return hits

def run():
    catalog = read_catalog(sys.argv[1])
    catalog = bubble(catalog, "yr")
    for item in find(catalog, "algorithms"):
        print(item["name"], item["yr"])

run()
`;

const PY_UNRELATED = `import random
import math

class Vector:
    def __init__(self, x, y):
        self.x = x
        self.y = y

    def length(self):
        return math.sqrt(self.x ** 2 + self.y ** 2)

    def scale(self, k):
        return Vector(self.x * k, self.y * k)

def monte_carlo_pi(samples):
    inside = 0
    for _ in range(samples):
        px, py = random.random(), random.random()
        if px * px + py * py <= 1.0:
            inside += 1
    return 4.0 * inside / samples

def fib(n, memo={}):
    if n in memo:
        return memo[n]
    if n < 2:
        return n
    memo[n] = fib(n - 1) + fib(n - 2)
    return memo[n]

if __name__ == "__main__":
    print(monte_carlo_pi(10000))
    print(Vector(3, 4).scale(2).length())
    print([fib(i) for i in range(20)])
`;

const doc = (id: string, src: string, kind: 'code' | 'text' = 'code', lang = 'python', starter?: ReturnType<typeof buildStarter>) =>
  makeDoc(id, src, kind, { lang, starter });

test('tokenizer drops comments and whitespace, normalises identifiers and literals', () => {
  const a = tokenizeCode('x = 5  # five\ny = "hi"\n', 'python').map((t) => t.t);
  const b = tokenizeCode('total   =   99\n\n\nname="there"   # other comment', 'python').map((t) => t.t);
  assert.deepEqual(a, ['ID', '=', 'N', 'ID', '=', 'S']);
  assert.deepEqual(a, b);
});

test('tokenizer: C-style comments, preprocessor lines, multi-char operators', () => {
  const src = '#include <stdio.h>\n/* block\n comment */\nint main(){ // hi\n i++; if(a<=b&&c!=d) return 0; }';
  const toks = tokenizeCode(src, 'c').map((t) => t.t);
  assert.deepEqual(toks, ['int', 'ID', '(', ')', '{', 'ID', '++', ';', 'if', '(', 'ID', '<=', 'ID', '&&', 'ID', '!=', 'ID', ')', 'return', 'N', ';', '}']);
});

test('tokenizer: comment markers inside strings are not comments; sql/lua use --', () => {
  assert.deepEqual(tokenizeCode('s = "# not a comment"', 'python').map((t) => t.t), ['ID', '=', 'S']);
  assert.deepEqual(tokenizeCode('SELECT a -- trailing\nFROM t', 'sql').map((t) => t.t), ['select', 'ID', 'from', 'ID']);
  assert.deepEqual(tokenizeCode('i-- ; // c', 'c').map((t) => t.t), ['ID', '--', ';']);
});

test('token offsets point at the original source', () => {
  const src = 'foo = 12 # c\nbar = "x"';
  for (const t of tokenizeCode(src, 'python')) assert.ok(src.slice(t.start, t.end).length > 0);
  const toks = tokenizeCode(src, 'python');
  assert.equal(src.slice(toks[2]!.start, toks[2]!.end), '12');
  assert.equal(src.slice(toks[5]!.start, toks[5]!.end), '"x"');
});

test('renamed variables, functions, strings and comments are still detected', () => {
  const m = comparePair(doc('a', PY_A), doc('b', PY_A_RENAMED))!;
  assert.ok(m, 'match expected');
  assert.ok(m.score > 0.85, `score ${m.score}`);
  assert.ok(m.jaccard > 0.6, `jaccard ${m.jaccard}`);
});

test('reordered functions are still detected', () => {
  const blocks = PY_A.split(/\n\n(?=def )/);
  assert.equal(blocks.length, 5);
  const reordered = [blocks[0], blocks[3], blocks[4], blocks[2], blocks[1]].join('\n\n');
  const m = comparePair(doc('a', PY_A), doc('b', reordered))!;
  assert.ok(m.score > 0.85, `score ${m.score}`);
});

test('unrelated programs score low', () => {
  const m = comparePair(doc('a', PY_A), doc('b', PY_UNRELATED));
  assert.ok(!m || m.score < 0.2, `score ${m?.score}`);
});

test('comments and whitespace are ignored: identical token streams score 1', () => {
  const spaced = PY_A.replace(/\n/g, '\n\n').replace(/    /g, '\t') + '\n# end\n';
  // tabs instead of spaces would break python, but the tokenizer must not care
  const m = comparePair(doc('a', PY_A), doc('b', spaced))!;
  assert.equal(m.score, 1);
  assert.equal(tokenizeCode(PY_A, 'python').length, tokenizeCode(spaced, 'python').length);
});

test('matched ranges map back to the original text of BOTH submissions', () => {
  const m = comparePair(doc('a', PY_A), doc('b', PY_A_RENAMED))!;
  assert.ok(m.rangesA.length >= 1 && m.rangesB.length >= 1);
  for (const [s, e] of m.rangesA) {
    assert.ok(s >= 0 && e <= PY_A.length && s < e);
  }
  const textA = m.rangesA.map(([s, e]) => PY_A.slice(s, e)).join('\n');
  const textB = m.rangesB.map(([s, e]) => PY_A_RENAMED.slice(s, e)).join('\n');
  assert.match(textA, /def sort_books\(books, key\)/);
  assert.match(textA, /books\[j\], books\[j \+ 1\] = books\[j \+ 1\], books\[j\]/);
  assert.match(textB, /def bubble\(catalog, field\)/);
  assert.match(textB, /catalog\[y\], catalog\[y \+ 1\] = catalog\[y \+ 1\], catalog\[y\]/);
  // comments are not part of a range start/end (ranges start on a token)
  assert.ok(!textB.startsWith('#'));
  // ranges are sorted, non-overlapping
  for (const rs of [m.rangesA, m.rangesB]) for (let i = 1; i < rs.length; i++) assert.ok(rs[i]![0] > rs[i - 1]![1]);
});

test('ranges for a partial copy cover only the copied part', () => {
  const copied = `def helper(values):\n    out = []\n    for v in values:\n        if v % 2 == 0 and v > 10:\n            out.append(v * 3 + 1)\n    return sorted(out, reverse=True)\n`;
  const A = `import os\nprint("prelude one")\nx = os.getcwd()\n${copied}\nprint(helper([1,2,3]))\n`;
  const B = `class Foo:\n    def bar(self):\n        return 42\n\nresult = [1, 2, 3]\n${copied}\nwhile True:\n    break\n`;
  const m = comparePair(doc('a', A), doc('b', B))!;
  const ta = m.rangesA.map(([s, e]) => A.slice(s, e)).join('|');
  const tb = m.rangesB.map(([s, e]) => B.slice(s, e)).join('|');
  assert.ok(ta.includes('def helper(values):'));
  assert.ok(ta.includes('return sorted(out, reverse=True)'));
  assert.ok(!ta.includes('import os') && !ta.includes('Foo'));
  assert.ok(!tb.includes('class Foo') && !tb.includes('while True'));
});

test('starter code is excluded: two students who only kept the template do not match', () => {
  const starter = `#include <stdio.h>\n\nint main() {\n    int values[10];\n    int count = 0;\n    for (int i = 0; i < 10; i++) {\n        if (scanf("%d", &values[i]) != 1) break;\n        count++;\n    }\n    // YOUR CODE HERE\n    return 0;\n}\n`;
  const stu1 = starter.replace('// YOUR CODE HERE', 'long sum = 0; for (int i = 0; i < count; i++) sum += values[i]; printf("%ld\\n", sum);');
  const stu2 = starter.replace('// YOUR CODE HERE', 'int best = values[0]; int j = 1; while (j < count) { best = values[j] > best ? values[j] : best; j += 1; } sprintf(buf, "%d", best); puts(buf);');
  const st = buildStarter([starter], 'code', 'c');
  const without = comparePair(doc('1', stu1, 'code', 'c'), doc('2', stu2, 'code', 'c'));
  const withS = comparePair(doc('1', stu1, 'code', 'c', st), doc('2', stu2, 'code', 'c', st));
  assert.ok(without && without.score > 0.5, 'sanity: without exclusion the template looks like a copy');
  assert.ok(!withS || withS.score < 0.2, `with exclusion score ${withS?.score}`);
});

test('starter exclusion does not hide a real copy of the student part', () => {
  const starter = `def solve(data):\n    total = 0\n    count = 0\n    for item in data:\n        total += item\n        count += 1\n    # YOUR CODE\n    return None\n`;
  const body = `    mean = total / count\n    var = sum((x - mean) ** 2 for x in data) / count\n    std = var ** 0.5\n    z = [(x - mean) / std for x in data]\n    return {"mean": mean, "std": std, "z": z, "max": max(z), "min": min(z)}\n`;
  const copy1 = starter.replace('    # YOUR CODE\n    return None\n', body);
  const copy2 = starter.replace('    # YOUR CODE\n    return None\n', body.replace(/mean/g, 'mu').replace(/std/g, 'sigma'));
  const st = buildStarter([starter], 'code', 'python');
  const m = comparePair(doc('1', copy1, 'code', 'python', st), doc('2', copy2, 'code', 'python', st))!;
  assert.ok(m.score > 0.8, `score ${m.score}`);
});

test('text shingling: copied paragraph with light edits is detected, ranges are character offsets', () => {
  const original = `Photosynthesis is the process by which green plants convert light energy into chemical energy. It takes place in the chloroplasts, where chlorophyll absorbs sunlight. The light dependent reactions produce ATP and NADPH, which are then used in the Calvin cycle to fix carbon dioxide into glucose.`;
  const edited = `In my own words I would say: photosynthesis is the process by which green plants convert light energy into chemical energy! It takes place within the chloroplasts, where chlorophyll absorbs sunlight. Then the light dependent reactions produce ATP and NADPH, which are used in the Calvin cycle to fix carbon dioxide into glucose.`;
  const other = `The French Revolution began in 1789 and led to the end of the monarchy. Political upheaval, economic hardship and Enlightenment ideas all contributed to the unrest across the country over the following decade.`;
  const m = comparePair(doc('a', original, 'text'), doc('b', edited, 'text'))!;
  assert.ok(m.score > 0.7, `score ${m.score}`);
  const sliceB = m.rangesB.map(([s, e]) => edited.slice(s, e)).join(' | ');
  assert.ok(sliceB.includes('photosynthesis is the process by which green plants convert light energy into chemical energy'));
  const none = comparePair(doc('a', original, 'text'), doc('c', other, 'text'));
  assert.ok(!none || none.score < 0.1);
});

test('tokenizeText lowercases and keeps offsets', () => {
  const src = "Hello, World! It's 5pm.";
  const t = tokenizeText(src);
  assert.deepEqual(t.map((x) => x.t), ['hello', 'world', "it's", '5pm']);
  assert.equal(src.slice(t[2]!.start, t[2]!.end), "It's");
});

test('concatFiles gives deterministic spans', () => {
  const { text, parts } = concatFiles({ 'b.py': 'BBB', 'a.py': 'AA' });
  assert.equal(text, 'AA\nBBB');
  assert.deepEqual(parts, [{ name: 'a.py', start: 0, end: 2 }, { name: 'b.py', start: 3, end: 6 }]);
});

// --- cohort -----------------------------------------------------------------------------------

function synthProgram(seed: number): string {
  // deterministic random programs: random expression trees over a small grammar, so unrelated programs
  // do not share long token runs by construction
  let st = (seed + 1) * 2654435761 >>> 0;
  const rnd = (n: number) => ((st = (Math.imul(st, 1664525) + 1013904223) >>> 0), (st >>> 8) % n);
  const ops = ['+', '-', '*', '%', '==', '<', '>', 'and', 'or', '//', '<=', '!='];
  const id = () => `v${seed}_${rnd(12)}`;
  const expr = (d: number): string => {
    const k = d <= 0 ? rnd(3) : rnd(9);
    switch (k) {
      case 0: return id();
      case 1: return String(rnd(900) + 1);
      case 2: return `"s${rnd(50)}"`;
      case 3: return `${id()}(${expr(d - 1)})`;
      case 4: return `${expr(d - 1)} ${ops[rnd(ops.length)]} ${expr(d - 1)}`;
      case 5: return `(${expr(d - 1)})`;
      case 6: return `${id()}[${expr(d - 1)}]`;
      case 7: return `${id()}.${id()}(${expr(d - 1)}, ${expr(d - 1)})`;
      default: return `not ${expr(d - 1)}`;
    }
  };
  const stmt = (ind: string): string => {
    switch (rnd(8)) {
      case 0: return `${ind}${id()} = ${expr(3)}`;
      case 1: return `${ind}if ${expr(2)}:\n${ind}    ${id()} = ${expr(2)}`;
      case 2: return `${ind}for ${id()} in ${expr(2)}:\n${ind}    ${id()}(${expr(2)})`;
      case 3: return `${ind}while ${expr(2)}:\n${ind}    ${id()} += ${expr(1)}`;
      case 4: return `${ind}${id()}(${expr(3)}, ${expr(2)})`;
      case 5: return `${ind}${id()}[${expr(1)}] = ${expr(3)}`;
      case 6: return `${ind}try:\n${ind}    ${id()} = ${expr(2)}\n${ind}except ${id()}:\n${ind}    pass`;
      default: return `${ind}print(${expr(3)})`;
    }
  };
  const out: string[] = ['import sys'];
  const nfun = 5 + rnd(4);
  for (let f = 0; f < nfun; f++) {
    out.push(`def f${seed}_${f}(${id()}, ${id()}):`);
    const n = 4 + rnd(6);
    for (let l = 0; l < n; l++) out.push(stmt('    '));
    out.push(`    return ${expr(2)}`);
  }
  return out.join('\n') + '\n';
}

test('cohort of 500 submissions: finds the planted copies fast, no false positives', () => {
  const items = Array.from({ length: 500 }, (_, i) => ({ id: `s${i}`, kind: 'code' as const, content: synthProgram(i), lang: 'python' }));
  // plant three copies with renames
  items[100] = { ...items[100]!, content: items[7]!.content.replace(/f7_/g, 'solve_').replace(/v7_(\d+)/g, 'q$1') };
  items[250] = { ...items[250]!, content: items[7]!.content.replace(/f7_/g, 'calc_').replace(/v7_(\d+)/g, 'm$1') };
  items[400] = { ...items[400]!, content: items[300]!.content + '\nprint("extra")\n' };
  const t0 = Date.now();
  const matches = analyzeCohort(items, { minScore: 0.5 });
  const ms = Date.now() - t0;
  const pairs = matches.map((m) => [m.a, m.b].sort().join('~'));
  assert.ok(pairs.includes('s100~s7'), pairs.join(','));
  assert.ok(pairs.includes('s250~s7'));
  assert.ok(pairs.includes('s300~s400'));
  assert.ok(pairs.includes('s100~s250'));
  assert.equal(matches.length, 4, `unexpected extra pairs: ${pairs.join(',')}`);
  assert.ok(ms < 15000, `took ${ms} ms`);
});

test('cohort skips tiny submissions and respects minScore', () => {
  const m = analyzeCohort([
    { id: 'a', kind: 'code', content: 'print(1)', lang: 'python' },
    { id: 'b', kind: 'code', content: 'print(1)', lang: 'python' },
  ]);
  assert.equal(m.length, 0);
});

test('cohort handles text answers separately from code', () => {
  const t = 'The mitochondria is the organelle that produces most of the chemical energy needed to power the cell biochemical reactions in eukaryotes.';
  const m = analyzeCohort([
    { id: 't1', kind: 'text', content: t },
    { id: 't2', kind: 'text', content: t.replace('produces', 'generates') },
    { id: 'c1', kind: 'code', content: synthProgram(1), lang: 'python' },
  ]);
  assert.equal(m.length, 1);
  assert.equal(m[0]!.kind, 'text');
});

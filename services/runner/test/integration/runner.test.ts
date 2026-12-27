import test, { after, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { hasImage, startRunner } from './helpers.ts';

let r: Awaited<ReturnType<typeof startRunner>>;
before(async () => {
  r = await startRunner();
});
after(async () => {
  await r.close();
  const left = execFileSync('docker', ['ps', '-aq', '--filter', 'label=turnin-runner=1']).toString().trim();
  assert.equal(left, '', 'no sandbox containers may be left behind');
});

describe('http contract', () => {
  test('health and languages', async () => {
    const h = await (await fetch(`${r.base}/health`)).json();
    assert.equal(h.ok, true);
    const l = await (await fetch(`${r.base}/languages`)).json();
    assert.equal(l.languages.length, 20);
    assert.ok(l.languages.find((x: { id: string }) => x.id === 'python'));
  });
  test('rejects bad signature, stale timestamp, replay, bad input', async () => {
    assert.equal((await r.post({ language: 'python', files: { 'main.py': '1' } }, { secret: 'z'.repeat(40) })).status, 401);
    assert.equal((await r.post({ language: 'python', files: { 'main.py': '1' } }, { ts: String(Math.floor(Date.now() / 1000) - 120) })).status, 401);
    const ts = String(Math.floor(Date.now() / 1000));
    const payload = { language: 'python', files: { 'main.py': 'print(1)' } };
    assert.equal((await r.post(payload, { ts })).status, 200);
    assert.equal((await r.post(payload, { ts })).status, 401); // identical signature replayed
    assert.equal((await r.post({ language: 'cobol', files: { 'a.x': '1' } })).json.error, 'unknown_language');
    assert.equal((await r.post({ language: 'python', files: { '../evil.py': '1' } })).json.error, 'bad_filename');
    assert.equal((await r.post({ language: 'python', files: { 'notes.txt': '1' } })).json.error, 'no_source_file');
    assert.equal((await r.post(null, { raw: '{not json' })).status, 400);
  });
  test('oversized body gets 413', async () => {
    const big = JSON.stringify({ language: 'python', files: { 'main.py': 'x'.repeat(1_100_000) } });
    const res = await r.post(null, { raw: big }).catch(() => ({ status: 413 }));
    assert.equal(res.status, 413);
  });
  test('unsigned request gets 401', async () => {
    const res = await fetch(`${r.base}/run`, { method: 'POST', body: '{}' });
    assert.equal(res.status, 401);
  });
});

describe('python sandbox', { skip: !hasImage('python:3.12-alpine') && 'python image not pulled' }, () => {
  test('hello world with timing and memory', async () => {
    const out = await r.run('python', { 'main.py': 'print("hello world")' });
    assert.equal(out.status, 'ok');
    assert.equal(out.stdout, 'hello world\n');
    assert.equal(out.exit_code, 0);
    assert.ok(out.time_ms > 0);
    assert.ok(out.memory_kb === null || out.memory_kb > 0);
  });
  test('stdin', async () => {
    const out = await r.run('python', { 'main.py': 'a=int(input());b=int(input());print(a+b)' }, { stdin: '19\n23\n' });
    assert.equal(out.stdout.trim(), '42');
  });
  test('multi file project with subdirectory import', async () => {
    const out = await r.run('python', { 'main.py': 'from lib.util import f\nprint(f())', 'lib/util.py': 'def f(): return "ok"', 'lib/__init__.py': '' });
    assert.equal(out.stdout.trim(), 'ok');
  });
  test('runtime error keeps stderr and exit code', async () => {
    const out = await r.run('python', { 'main.py': 'raise ValueError("boom")' });
    assert.equal(out.status, 'runtime_error');
    assert.equal(out.exit_code, 1);
    assert.match(out.stderr, /ValueError: boom/);
  });
  test('infinite loop -> timeout and container is removed', async () => {
    const t = Date.now();
    const out = await r.run('python', { 'main.py': 'while True: pass' }, { time_limit_ms: 1000 });
    assert.equal(out.status, 'timeout');
    assert.ok(Date.now() - t < 8000);
  });
  test('memory bomb -> memory', async () => {
    const out = await r.run('python', { 'main.py': 'x=[]\nwhile True: x.append(bytearray(10**7))' }, { memory_mb: 64, time_limit_ms: 8000 });
    assert.equal(out.status, 'memory');
  });
  test('fork bomb is contained by the pids limit and the host survives', async () => {
    const code = 'import os\nwhile True:\n    try:\n        os.fork()\n    except OSError:\n        pass';
    const out = await r.run('python', { 'main.py': code }, { time_limit_ms: 3000 });
    assert.ok(['timeout', 'runtime_error', 'memory'].includes(out.status), out.status);
    const after = await r.run('python', { 'main.py': 'print("still alive")' });
    assert.equal(after.stdout.trim(), 'still alive');
  });
  test('network is unreachable', async () => {
    const code = `import socket
try:
    s=socket.create_connection(("1.1.1.1",53),timeout=3); print("CONNECTED")
except Exception as e:
    print("blocked", type(e).__name__)`;
    const out = await r.run('python', { 'main.py': code });
    assert.match(out.stdout, /blocked/);
    assert.doesNotMatch(out.stdout, /CONNECTED/);
  });
  test('root filesystem is read-only, only /work and /tmp are writable', async () => {
    const code = `import os
def w(p):
    try:
        open(p,"w").write("x"); return "wrote"
    except OSError as e:
        return "denied"
print(w("/etc/pwned"), w("/usr/pwned"), w("/pwned"), w("/work/ok.txt"), w("/src/pwned"))`;
    const out = await r.run('python', { 'main.py': code });
    assert.equal(out.stdout.trim(), 'denied denied denied wrote denied');
  });
  test('runs unprivileged without capabilities', async () => {
    const code = `import os
print(os.getuid(), os.getgid())
print(open("/proc/self/status").read().split("CapEff:")[1].split()[0])
try:
    os.setuid(0); print("ROOT")
except OSError: print("noroot")`;
    const out = await r.run('python', { 'main.py': code });
    const [ids, caps, root] = out.stdout.trim().split('\n');
    assert.equal(ids, '65534 65534');
    assert.equal(caps, '0000000000000000');
    assert.equal(root, 'noroot');
  });
  test('output flood is capped at 64 KB and the run is stopped', async () => {
    const out = await r.run('python', { 'main.py': 'while True: print("A"*1000)' }, { time_limit_ms: 8000 });
    assert.equal(out.truncated, true);
    assert.ok(out.stdout.length <= 64 * 1024);
    assert.equal(out.status, 'runtime_error');
  });
  test('host environment and other runs are not visible', async () => {
    const out = await r.run('python', { 'main.py': 'import os;print(sorted(k for k in os.environ if "SECRET" in k), os.listdir("/src"))' });
    assert.equal(out.stdout.trim(), "[] ['main.py']");
  });
  test('concurrent runs are isolated', async () => {
    const outs = await Promise.all(
      [1, 2, 3, 4, 5, 6].map((i) => r.run('python', { 'main.py': `import os;open("/work/x","w").write("${i}");print(open("/work/x").read())` })),
    );
    assert.deepEqual(outs.map((o) => o.stdout.trim()), ['1', '2', '3', '4', '5', '6']);
  });
});

describe('javascript sandbox', { skip: !hasImage('node:20-alpine') && 'node image not pulled' }, () => {
  test('hello world and stdin', async () => {
    const out = await r.run('javascript', { 'main.js': 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log("hello "+d.trim()))' }, { stdin: 'turnin\n' });
    assert.equal(out.status, 'ok');
    assert.equal(out.stdout.trim(), 'hello turnin');
  });
  test('uncaught exception', async () => {
    const out = await r.run('javascript', { 'main.js': 'throw new Error("x")' });
    assert.equal(out.status, 'runtime_error');
    assert.match(out.stderr, /Error: x/);
  });
  test('infinite loop -> timeout', async () => {
    const out = await r.run('javascript', { 'main.js': 'for(;;){}' }, { time_limit_ms: 800 });
    assert.equal(out.status, 'timeout');
  });
  test('memory bomb -> memory', async () => {
    const out = await r.run('javascript', { 'main.js': 'const a=[];for(;;)a.push(Buffer.alloc(1e7,1))' }, { memory_mb: 64, time_limit_ms: 8000 });
    assert.equal(out.status, 'memory');
  });
  test('child_process cannot reach the network', async () => {
    const out = await r.run('javascript', { 'main.js': 'require("net").connect(53,"1.1.1.1").on("error",e=>console.log("blocked",e.code)).setTimeout(3000,function(){console.log("blocked timeout");this.destroy()})' });
    assert.match(out.stdout, /blocked/);
  });
});

describe('compiled languages', { skip: !hasImage('gcc:13-bookworm') && 'gcc image not pulled' }, () => {
  test('c hello world', async () => {
    const out = await r.run('c', { 'main.c': '#include <stdio.h>\nint main(){puts("hi from c");return 0;}' });
    assert.equal(out.status, 'ok');
    assert.equal(out.stdout, 'hi from c\n');
  });
  test('c compile error returns compiler output', async () => {
    const out = await r.run('c', { 'main.c': 'int main(){ return x; }' });
    assert.equal(out.status, 'compile_error');
    assert.match(out.compile_output, /'x' undeclared|undeclared/);
    assert.equal(out.stdout, '');
  });
  test('cpp with stdin and a second source file', async () => {
    const out = await r.run(
      'cpp',
      { 'main.cpp': '#include <iostream>\nint twice(int);\nint main(){int n;std::cin>>n;std::cout<<twice(n)<<"\\n";}', 'util.cpp': 'int twice(int x){return 2*x;}' },
      { stdin: '21' },
    );
    assert.equal(out.stdout.trim(), '42');
  });
  test('c segfault -> runtime_error', async () => {
    const out = await r.run('c', { 'main.c': 'int main(){int*p=0;return *p;}' });
    assert.equal(out.status, 'runtime_error');
  });
  test('c infinite loop -> timeout', async () => {
    const out = await r.run('c', { 'main.c': 'int main(){for(;;);}' }, { time_limit_ms: 800 });
    assert.equal(out.status, 'timeout');
  });
});

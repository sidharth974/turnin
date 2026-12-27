import { $, $$, loopScene, type } from '../util.js';

const KW = {
  py: /^(def|for|in|if|or|and|not|return|while|else|elif|import|from|class|True|False|None|print)$/,
  js: /^(function|let|const|var|for|if|else|return|while|true|false|null|new|of|in|class)$/,
};
const TOK = {
  py: /("""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|#[^\n]*|\b\d+\b|[A-Za-z_]\w*)/g,
  js: /("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|\/\/[^\n]*|\b\d+\b|[A-Za-z_]\w*)/g,
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const MARK = '\u2063';

function highlight(src, lang) {
  let out = '';
  let last = 0;
  src.replace(TOK[lang], (m, _g, idx) => {
    out += esc(src.slice(last, idx));
    last = idx + m.length;
    let cls = '';
    if (/^("|')/.test(m) || m.startsWith('"""')) cls = 's';
    else if (m.startsWith('#') || m.startsWith('//')) cls = 'c';
    else if (/^\d/.test(m)) cls = 'n';
    else if (KW[lang].test(m)) cls = 'k';
    else if (src[idx + m.length] === '(' || src.slice(Math.max(0, idx - 4), idx) === 'def ' || src.slice(Math.max(0, idx - 9), idx) === 'function ') cls = 'f';
    out += cls ? `<span class="${cls}">${esc(m)}</span>` : esc(m);
    return m;
  });
  return out + esc(src.slice(last));
}
function render(text, caret, lang) {
  const withMark = text.slice(0, caret) + MARK + text.slice(caret);
  const html = highlight(withMark, lang);
  return html.split('\n').map((l, i) => `<span class="ln">${i + 1}</span>${l}`).join('\n').replace(MARK, '<i class="caret"></i>').replace(MARK, '');
}

export function initCodelab(root) {
  const ed = $('.ed', root);
  const src = $('.ed-src', ed);
  const lang = root.dataset.lang || 'py';
  const final = src.textContent;
  ed.style.setProperty('--lines', String(final.split('\n').length));
  const fix = root.dataset.fix;
  const bug = root.dataset.bug;
  const failIdx = (root.dataset.fail || '').split(',').map(Number);
  // static equivalent: highlighted final code with line numbers
  src.innerHTML = render(final, -1, lang).replace('<i class="caret"></i>', '');
  const buggy = final.replace(fix, bug);
  let p = 0; while (bug[p] === fix[p]) p++;
  let s = 0; while (bug[bug.length - 1 - s] === fix[fix.length - 1 - s] && s < bug.length - p) s++;
  const insert = fix.slice(p, fix.length - s);
  const insertAt = buggy.indexOf(bug) + p;

  const tests = $$('.ed-tests li:not(.hid)', ed);
  const sum = $('.ed-sum', ed);
  const runBtn = $('.ed-run', ed);
  const pastes = $('.ed-pastes', ed);
  const finalSum = sum.textContent;
  const finalPastes = pastes.textContent;

  const resetTests = () => {
    tests.forEach((t) => t.classList.remove('pass', 'fail', 'run', 'pop'));
    sum.textContent = 'Not run yet';
    ed.classList.remove('red'); ed.classList.add('idle');
  };
  async function runTests(c, fails) {
    runBtn.classList.add('press'); await c.sleep(150); runBtn.classList.remove('press');
    runBtn.classList.add('busy'); resetTests();
    sum.textContent = 'Running…';
    await c.sleep(700);
    runBtn.classList.remove('busy');
    ed.classList.remove('idle');
    let ok = 0;
    for (let i = 0; i < tests.length; i++) {
      tests[i].classList.add('run');
      await c.sleep(420);
      tests[i].classList.remove('run');
      const bad = fails.includes(i);
      tests[i].classList.add(bad ? 'fail' : 'pass', 'pop');
      if (!bad) ok++;
      sum.textContent = `${ok} of ${tests.length} passing`;
      ed.classList.toggle('red', ok < i + 1);
      const t = tests[i]; setTimeout(() => t.classList.remove('pop'), 260);
    }
  }

  loopScene(root, async (c) => {
    let text = ''; let caret = 0;
    const draw = () => { src.innerHTML = render(text, caret, lang); };
    ed.classList.remove('pasting', 'toast', 'shake', 'pasted', 'red');
    pastes.textContent = '0 paste attempts so far';
    resetTests(); draw();
    await c.sleep(900);
    await type(c, buggy, (t, i) => { text = t; caret = i; draw(); }, 17, 20);
    await c.sleep(700);
    // a paste attempt is refused, politely
    ed.classList.add('pasting'); await c.sleep(750);
    ed.classList.add('shake', 'toast'); ed.classList.add('pasted');
    pastes.textContent = finalPastes;
    await c.sleep(450); ed.classList.remove('pasting', 'shake');
    await c.sleep(2400); ed.classList.remove('toast');
    await c.sleep(500);
    await runTests(c, failIdx);
    await c.sleep(1500);
    // fix the bug by typing, never pasting
    text = buggy; caret = insertAt; draw();
    await c.sleep(600);
    for (let i = 1; i <= insert.length; i++) {
      text = buggy.slice(0, insertAt) + insert.slice(0, i) + buggy.slice(insertAt); caret = insertAt + i; draw();
      await c.sleep(260);
    }
    await c.sleep(800);
    await runTests(c, []);
    sum.textContent = finalSum;
    await c.sleep(3600);
  }, { gap: 500, threshold: 0.35 });
}

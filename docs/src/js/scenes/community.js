import { $, $$, loopScene, setNum } from '../util.js';

const EXTRA = [
  ['14:26', 'Ananya Rao', 'locked a thread', 'Reason: the question was answered; kept open for reading only.'],
  ['14:51', 'Prof. P. Bose', 'removed a comment', 'Reason: it shared a full assignment solution before the deadline.'],
  ['15:10', 'Ananya Rao', 'approved 1 join request', 'Reason: the applicant is on the course roster.'],
];
const html = ([t, who, what, why]) => `<time>${t}</time><span><b>${who}</b> ${what}<em>${why}</em></span>`;

export function initCommunity(root) {
  const cm = $('.cm', root);
  const members = $$('.cm-members li', cm);
  const count = $('.cm-count', cm);
  const ul = $('.cm-log ul', cm);
  const base = $$('li', ul).map((li) => [$('time', li).textContent, $('b', li).textContent, li.querySelector('span').childNodes[1].textContent.trim(), $('em', li).textContent]);
  const entries = [...base.slice().reverse(), ...EXTRA];
  loopScene(root, async (c) => {
    cm.classList.add('pre');
    members.forEach((m) => m.classList.remove('in'));
    ul.innerHTML = ''; setNum(count, 0);
    await c.sleep(700);
    for (let i = 0; i < members.length; i++) { members[i].classList.add('in'); setNum(count, i + 1); await c.sleep(560); }
    await c.sleep(500);
    for (const e of entries) {
      const li = document.createElement('li');
      li.className = 'new'; li.innerHTML = html(e);
      ul.prepend(li);
      while (ul.children.length > 8) ul.lastChild.remove();
      await c.sleep(1500);
    }
    await c.sleep(3000);
  }, { gap: 600 });
}

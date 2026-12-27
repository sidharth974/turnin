import { $, loopScene, type, countTo } from '../util.js';

export function initDoubts(root) {
  const db = $('.db', root);
  const qtext = $('.db-qtext', db);
  const full = qtext.textContent;
  const status = $('.db-status', db);
  const label = $('span', status);
  const help = $('.db-help', db);
  const helpN = $('em', help);
  const clock = $('.db-clock', db);
  const set = (name) => { status.className = `db-status chip ${name === 'resolved' ? 'ok ' : ''}s-${name}`; label.textContent = name[0].toUpperCase() + name.slice(1); };
  loopScene(root, async (c) => {
    db.classList.remove('q', 'a', 'w');
    help.classList.remove('on', 'bump'); helpN.textContent = '0';
    qtext.textContent = ''; set('open'); clock.textContent = '6d 23h left'; db.style.setProperty('--wp', '1');
    await c.sleep(900);
    db.classList.add('q');
    await c.sleep(400);
    await type(c, full, (s) => { qtext.textContent = s; }, 22, 20);
    await c.sleep(1400);
    db.classList.add('a'); set('answered');
    await c.sleep(1800);
    help.classList.add('on', 'bump'); helpN.textContent = '1';
    await c.sleep(220); help.classList.remove('bump');
    await c.sleep(500); set('resolved');
    await c.sleep(900);
    db.classList.add('w');
    await c.sleep(700);
    const start = 167; const end = 143;
    for (let h = start; h >= end; h--) {
      clock.textContent = `${Math.floor(h / 24)}d ${h % 24}h left`;
      db.style.setProperty('--wp', (h / 168).toFixed(3));
      await c.sleep(85);
    }
    await c.sleep(3600);
  }, { gap: 600 });
  void countTo;
}

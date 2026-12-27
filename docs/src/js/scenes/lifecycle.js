import { $, $$, loopScene, type, countTo } from '../util.js';

export function initLifecycle(root) {
  const card = $('.lc', root);
  const typed = $('.lc-typed', card);
  const full = typed.textContent;
  const steps = $$('.lc-steps li', card);
  const score = $('.lc-score b', card);
  const submit = $('.lc-submit', card);
  const stage = (n) => {
    steps.forEach((li, i) => li.classList.toggle('on', i <= n));
    card.style.setProperty('--lp', String(n / 3));
    card.classList.toggle('d', n >= 1);
    card.classList.toggle('sub', n >= 2);
    card.classList.toggle('gr', n >= 3);
  };
  loopScene(root, async (c) => {
    stage(0); typed.textContent = ''; score.textContent = '0';
    card.classList.remove('typing');
    await c.sleep(1300);
    stage(1); card.classList.add('typing');
    await c.sleep(500);
    await type(c, full, (s) => { typed.textContent = s; }, 24, 26);
    card.classList.remove('typing');
    await c.sleep(700);
    submit.classList.add('press'); await c.sleep(180); submit.classList.remove('press');
    stage(2);
    await c.sleep(1700);
    stage(3);
    await countTo(score, 18, 1200);
    await c.sleep(2600);
  }, { gap: 800 });
}

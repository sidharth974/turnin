import { $, $$, loopScene, countTo, setNum } from '../util.js';

export function initStreak(root) {
  const sk = $('.sk', root);
  const ring = $('.sk-fg', sk);
  const ringN = $('.sk-ring-in b', sk);
  const flameN = $('.sk-flame b', sk);
  const flame = $('.sk-fl', sk);
  const days = $$('.sk-week li', sk);
  const rate = $('.sk-rbar i', sk);
  const rateN = $('.sk-rate b', sk);
  loopScene(root, async (c) => {
    days.forEach((d, i) => d.classList.toggle('done', false));
    ring.style.strokeDasharray = '0 100'; setNum(ringN, 0); setNum(flameN, 6);
    rate.style.setProperty('--rp', '0'); setNum(rateN, 0);
    await c.sleep(900);
    for (let i = 0; i < 5; i++) {
      days[i].classList.add('done', 'pop');
      ring.style.strokeDasharray = `${((i + 1) / 7 * 100).toFixed(1)} 100`;
      setNum(ringN, i + 1);
      const d = days[i]; setTimeout(() => d.classList.remove('pop'), 300);
      await c.sleep(520);
    }
    flame.classList.add('pop'); setNum(flameN, 7);
    await c.sleep(450); flame.classList.remove('pop');
    rate.style.setProperty('--rp', '.92');
    await countTo(rateN, 92, 1100);
    await c.sleep(4200);
  }, { gap: 400 });
}

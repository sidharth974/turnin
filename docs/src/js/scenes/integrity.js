import { $, $$, loopScene, countTo, setNum, clamp, reduced } from '../util.js';

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function initIntegrity(root) {
  const ig = $('.ig', root);
  const panes = $$('.ig-code', ig);
  const score = $('.ig-score b', ig);
  const meter = $('.ig-meter i', ig);
  const bars = $$('.tl-bars i', ig);
  const head = $('.tl-head', ig);
  const time = $('.tl-time', ig);
  const away = $('.tl-away', ig);
  const ticks = $$('.tl-tick', ig);
  const [chars, pastes, secs] = $$('.tl-stats b', ig);
  const TOTAL = 252;
  const final = { score: 0.82 };
  meter.style.setProperty('--m', '1');
  const setTL = (p) => {
    head.parentElement.style.setProperty('--ph', p.toFixed(4));
    ig.style.setProperty('--ph', p.toFixed(4));
    head.style.left = `calc(${p} * (100% - 12px) + 6px)`;
    time.textContent = `${fmt(p * TOTAL)} / ${fmt(TOTAL)}`;
    const idx = Math.floor(p * bars.length);
    bars.forEach((b, i) => b.style.setProperty('--bs', i <= idx ? '1' : '0'));
    chars.textContent = String(Math.round(318 * p));
    pastes.textContent = String((p > 0.21 ? 1 : 0) + (p > 0.63 ? 1 : 0));
    secs.textContent = String(Math.round(14 * clamp((p - 0.36) / 0.08)));
    away.style.opacity = p > 0.36 ? '1' : '0';
    ticks[0].style.opacity = p > 0.21 ? '1' : '0';
    ticks[1].style.opacity = p > 0.63 ? '1' : '0';
  };
  const setHit = (b, on) => panes.forEach((pn) => $$(`li[data-b="${b}"]`, pn).forEach((li) => li.classList.toggle('hit', on)));
  const setBlock = async (c, b) => {
    for (const pn of panes) for (const li of $$(`li[data-b="${b}"]`, pn)) { li.classList.add('hit'); }
    await c.sleep(0);
  };
  if (reduced()) return;
  loopScene(root, async (c) => {
    ig.classList.add('armed');
    setHit(1, false); setHit(2, false);
    setNum(score, 0); meter.style.setProperty('--m', '0');
    setTL(0);
    await c.sleep(900);
    for (const li of $$('li[data-b="1"]', panes[0])) { li.classList.add('hit'); await c.sleep(110); }
    for (const li of $$('li[data-b="1"]', panes[1])) { li.classList.add('hit'); await c.sleep(60); }
    meter.style.setProperty('--m', '.5'); await countTo(score, 0.46, 700, 0);
    await c.sleep(600);
    for (const li of $$('li[data-b="2"]', panes[0])) { li.classList.add('hit'); await c.sleep(110); }
    for (const li of $$('li[data-b="2"]', panes[1])) { li.classList.add('hit'); await c.sleep(60); }
    meter.style.setProperty('--m', '1'); await countTo(score, final.score, 800, 0.46);
    await c.sleep(1600);
    // typing replay
    const t0 = performance.now();
    const dur = 6500;
    await new Promise((res) => {
      const step = (t) => {
        if (!c.alive()) return res();
        const p = clamp((t - t0) / dur);
        setTL(p);
        if (p < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    await c.sleep(3800);
  }, { gap: 400, threshold: 0.25 });
  void setBlock;
}

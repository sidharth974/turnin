import { $, $$, reduced, clamp } from '../util.js';

export function initLayers(root) {
  const ly = $('.ly', root);
  const layers = $$('.ly-l', ly);
  const wrap = root.closest('.ly-wrap');
  const items = wrap ? $$('.ly-item', wrap) : [];
  if (reduced()) return;
  ly.classList.add('armed');
  const show = (k) => {
    layers.forEach((l, i) => { l.classList.toggle('on', i <= k); l.classList.toggle('cur', i === k); });
    items.forEach((it, i) => { it.classList.toggle('cur', i === k); it.classList.toggle('dim', i > k); });
  };
  show(-1);
  if (matchMedia('(min-width:920px)').matches && items.length) {
    // scroll-linked: the stack builds up as each paragraph passes the reading line
    let t = false;
    const upd = () => {
      t = false;
      const line = innerHeight * 0.62;
      let k = -1;
      items.forEach((it, i) => { if (it.getBoundingClientRect().top < line) k = i; });
      show(k);
    };
    addEventListener('scroll', () => { if (!t) { t = true; requestAnimationFrame(upd); } }, { passive: true });
    addEventListener('resize', upd);
    upd();
  } else {
    let started = false;
    new IntersectionObserver((es) => {
      if (started || !es[0].isIntersecting) return;
      started = true;
      layers.forEach((_, i) => setTimeout(() => show(i), 350 + i * 420));
      setTimeout(() => items.forEach((it) => it.classList.remove('dim')), 350 + layers.length * 420);
    }, { threshold: 0.4 }).observe(ly);
  }
  void clamp;
}

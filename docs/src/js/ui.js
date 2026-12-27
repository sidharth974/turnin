import { $, $$, clamp, reduced, countTo } from './util.js';

export function initTheme() {
  const root = document.documentElement;
  const btn = $('[data-theme-toggle]');
  if (!btn) return;
  const effective = () => root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  btn.addEventListener('click', () => {
    const next = effective() === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('turnin-theme', next); } catch (e) { /* storage unavailable */ }
  });
}

export function initNav() {
  const nav = $('[data-nav]');
  const btn = $('[data-menu]');
  if (btn) {
    const set = (open) => { nav.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
    btn.addEventListener('click', () => set(!nav.classList.contains('open')));
    nav.addEventListener('click', (e) => { if (e.target.closest('.nav-links a')) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
    matchMedia('(min-width:1020px)').addEventListener('change', () => set(false));
  }
  const bar = $('.progress');
  const hero = $('.hero');
  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const y = window.scrollY;
    nav.classList.toggle('scrolled', y > 8);
    const max = document.documentElement.scrollHeight - innerHeight;
    if (bar) bar.style.setProperty('--p', max > 0 ? clamp(y / max).toFixed(4) : 0);
    if (hero && !reduced() && y < 900) hero.style.setProperty('--py', `${(y * 0.18).toFixed(1)}px`);
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
}

export function initReveal() {
  $$('[data-stagger]').forEach((p) => Array.from(p.children).forEach((c, i) => { c.classList.add('rv'); c.style.setProperty('--d', Math.min(i, 6)); }));
  const els = $$('.rv, .rv-l, .hl');
  if (!('IntersectionObserver' in window) || reduced()) { els.forEach((e) => e.classList.add('in')); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  els.forEach((e) => io.observe(e));
}

export function initCountUps() {
  const els = $$('[data-count]').filter((e) => e.dataset.countTrigger !== 'none' && !e.closest('[data-scene]'));
  if (reduced() || !els.length) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    countTo(e.target, Number(e.target.dataset.count), 1400);
  }), { threshold: 0.6 });
  els.forEach((e) => { e.textContent = (0).toFixed(Number(e.dataset.dec || 0)) + (e.dataset.suffix || ''); io.observe(e); });
}

const fine = matchMedia('(hover:hover) and (pointer:fine)');
export function initPointerFx() {
  if (reduced() || !fine.matches) return;
  $$('[data-magnetic]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1)}px,${((e.clientY - r.top - r.height / 2) * 0.28).toFixed(1)}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
  $$('[data-tilt]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.classList.add('tilting');
      el.style.setProperty('--ry', `${(x * 9).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${(-y * 9).toFixed(2)}deg`);
    });
    el.addEventListener('pointerleave', () => { el.classList.remove('tilting'); el.style.setProperty('--ry', '0deg'); el.style.setProperty('--rx', '0deg'); });
  });
}

/** Floating "03 / 08 Section" indicator for pages that mark sections with data-sec="Title". */
export function initIndicator() {
  const secs = $$('[data-sec]');
  if (secs.length < 3) return;
  const el = document.createElement('div');
  el.className = 'indicator';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<b></b><span></span><span class="dots">${secs.map(() => '<i></i>').join('')}</span>`;
  document.body.appendChild(el);
  const [num, label] = [$('b', el), $('span', el)];
  const dots = $$('.dots i', el);
  let cur = -1;
  const upd = () => {
    const line = innerHeight * 0.4;
    let k = -1;
    secs.forEach((s, i) => { if (s.getBoundingClientRect().top < line) k = i; });
    const foot = $('.footer');
    el.classList.toggle('show', k >= 0 && !(foot && foot.getBoundingClientRect().top < innerHeight - 40));
    if (k === cur || k < 0) return;
    cur = k;
    num.textContent = `${String(k + 1).padStart(2, '0')} / ${String(secs.length).padStart(2, '0')}`;
    label.textContent = secs[k].dataset.sec;
    dots.forEach((d, i) => d.classList.toggle('on', i === k));
  };
  let t = false;
  addEventListener('scroll', () => { if (!t) { t = true; requestAnimationFrame(() => { t = false; upd(); }); } }, { passive: true });
  upd();
}

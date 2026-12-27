// Shared helpers for scene modules. Every scene ships its final state in the HTML (static equivalent);
// loopScene() only replays it when motion is allowed and the scene is on screen.
export const reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
export const reduced = () => reducedMQ.matches;
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ABORT = Symbol('abort');

/** Runs `run(ctl)` repeatedly while `root` is visible and the tab is active. ctl.sleep() aborts cleanly when hidden. */
export function loopScene(root, run, { gap = 3200, threshold = 0.3 } = {}) {
  if (reduced()) return;
  let gen = 0;
  let vis = false;
  const alive = (g) => g === gen && vis && !document.hidden;
  const mkCtl = (g) => ({
    alive: () => alive(g),
    sleep: (ms) => new Promise((res, rej) => setTimeout(() => (alive(g) ? res() : rej(ABORT)), ms)),
  });
  async function go() {
    const g = ++gen;
    const ctl = mkCtl(g);
    root.classList.add('is-playing');
    try {
      while (alive(g)) { await run(ctl); await ctl.sleep(gap); }
    } catch (e) { if (e !== ABORT) console.error(e); }
  }
  const set = (v) => {
    if (v === vis) return;
    vis = v;
    if (v) go(); else gen++;
  };
  new IntersectionObserver((es) => set(es[es.length - 1].isIntersecting), { threshold }).observe(root);
  document.addEventListener('visibilitychange', () => { if (document.hidden) gen++; else if (vis) go(); });
}

export async function type(ctl, text, onChar, speed = 28, jitter = 22) {
  for (let i = 1; i <= text.length; i++) {
    onChar(text.slice(0, i), i);
    const ch = text[i - 1];
    await ctl.sleep(ch === ' ' ? speed * 0.5 : ch === '\n' ? speed * 4 : speed + Math.random() * jitter);
  }
}

/** Animated number. Formatting is read from data-dec / data-suffix on the element. */
export function countTo(el, to, dur = 1100, from = 0) {
  const dec = Number(el.dataset.dec || 0);
  const suf = el.dataset.suffix || '';
  const fmt = (v) => v.toFixed(dec) + suf;
  if (reduced()) { el.textContent = fmt(to); return Promise.resolve(); }
  return new Promise((res) => {
    const t0 = performance.now();
    const tick = (t) => {
      const p = clamp((t - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(tick); else res();
    };
    requestAnimationFrame(tick);
  });
}
export const setNum = (el, v) => { const d = Number(el.dataset.dec || 0); el.textContent = v.toFixed(d) + (el.dataset.suffix || ''); };

import { $, $$, reduced } from '../util.js';

export function initNotFound() {
  if (reduced()) return;
  const eyes = $$('.nf-eyes i');
  const card = $('.nf-card');
  addEventListener('pointermove', (e) => {
    eyes.forEach((eye) => {
      const r = eye.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const m = Math.min(5.5, d / 14);
      eye.style.setProperty('--ex', `${((dx / d) * m).toFixed(2)}px`);
      eye.style.setProperty('--ey', `${((dy / d) * m).toFixed(2)}px`);
    });
  }, { passive: true });
  if (card) card.addEventListener('click', () => {
    const s = $('.nf-stamp', card);
    s.style.animation = 'none'; void s.offsetWidth; s.style.animation = '';
  });
}

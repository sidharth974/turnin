import { $ } from './util.js';
import { initTheme, initNav, initReveal, initCountUps, initPointerFx, initIndicator } from './ui.js';
import { initLifecycle } from './scenes/lifecycle.js';
import { initCodelab } from './scenes/codelab.js';
import { initIntegrity } from './scenes/integrity.js';
import { initDoubts } from './scenes/doubts.js';
import { initCommunity } from './scenes/community.js';
import { initStreak } from './scenes/streak.js';
import { initLayers } from './scenes/layers.js';
import { initNotFound } from './scenes/notfound.js';

const scenes = { lifecycle: initLifecycle, codelab: initCodelab, integrity: initIntegrity, doubts: initDoubts, community: initCommunity, streak: initStreak, layers: initLayers };

function boot() {
  initTheme();
  initNav();
  initReveal();
  initCountUps();
  initPointerFx();
  initIndicator();
  document.querySelectorAll('[data-scene]').forEach((el) => {
    const init = scenes[el.dataset.scene];
    if (init) try { init(el); } catch (e) { console.error(`scene ${el.dataset.scene}`, e); }
  });
  if ($('[data-page="404"]')) initNotFound();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

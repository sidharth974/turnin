// Scroll reveals, light/dark toggle, accent switcher and the drifting phone carousel.
// Everything degrades to a static page without JavaScript.
(function () {
  var root = document.documentElement;
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var save = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } };

  // reveal on scroll
  var els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) els.forEach(function (e) { e.classList.add('in'); });
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    els.forEach(function (e) { io.observe(e); });
  }

  // light / dark
  function setMode(m) {
    root.dataset.theme = m;
    document.querySelectorAll('[data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', String(m === 'dark')); });
  }
  document.querySelectorAll('[data-theme-toggle],[data-mode]').forEach(function (b) {
    b.addEventListener('click', function () {
      var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      setMode(next); save('turnin-theme', next);
    });
  });
  setMode(root.dataset.theme === 'dark' ? 'dark' : 'light');

  // accent themes re-colour every mock-up (and the site) live
  var buttons = document.querySelectorAll('.themebar [data-acc]');
  function setAcc(a) {
    if (a === 'indigo') root.removeAttribute('data-acc'); else root.dataset.acc = a;
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.acc === a)); });
  }
  buttons.forEach(function (b) {
    b.addEventListener('click', function () { setAcc(b.dataset.acc); save('turnin-accent', b.dataset.acc); });
  });
  setAcc(root.dataset.acc || 'indigo');

  // carousel: drifts sideways on its own, pauses while you touch, hover or focus it
  var track = document.querySelector('.showcase .track');
  if (!track || reduced) return;
  var SPEED = 34, pos = 0, last = 0, hold = 0, inView = false, back = false;
  var pause = function (ms) { hold = Date.now() + ms; pos = track.scrollLeft; };
  ['mouseenter', 'mousedown', 'touchstart', 'wheel', 'focusin', 'keydown'].forEach(function (ev) { track.addEventListener(ev, function () { pause(4000); }, { passive: true }); });
  ['mouseleave', 'touchend'].forEach(function (ev) { track.addEventListener(ev, function () { pause(1800); }, { passive: true }); });
  track.addEventListener('scroll', function () { if (!back && Date.now() < hold) pos = track.scrollLeft; }, { passive: true });
  function tick(t) {
    requestAnimationFrame(tick);
    var dt = last ? Math.min(t - last, 64) : 0;
    last = t;
    if (!inView || back || Date.now() < hold || document.hidden) return;
    var max = track.scrollWidth - track.clientWidth;
    if (pos >= max - 1) {
      back = true;
      setTimeout(function () {
        track.classList.remove('auto');
        track.scrollTo({ left: 0, behavior: 'smooth' });
        setTimeout(function () { pos = 0; back = false; last = 0; }, 1400);
      }, 1200);
      return;
    }
    track.classList.add('auto');
    pos = Math.min(max, pos + (SPEED * dt) / 1000);
    track.scrollLeft = pos;
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { inView = es[0].isIntersecting; if (inView) { pos = track.scrollLeft; last = 0; } }, { threshold: 0.3 }).observe(track);
  } else inView = true;
  requestAnimationFrame(tick);
})();

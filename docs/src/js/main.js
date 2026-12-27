// Turnin site: scroll reveal, nav hairline, and the animated phones drawn in HTML/CSS
// (hero demo loop, scroll-driven story, theme/accent gallery, tilt, floating chips, counters).
// Everything degrades to a static page without JavaScript; prefers-reduced-motion keeps first frames only.
(function () {
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var dark = matchMedia('(prefers-color-scheme: dark)');
  var $ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var $1 = function (s, r) { return (r || document).querySelector(s); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  // ---- reveal: fade + 12px rise, staggered
  var els = $('.reveal');
  if (reduced || !('IntersectionObserver' in window)) {
    els.forEach(function (e) { e.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (es) {
      var n = 0;
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.style.setProperty('--d', (n++ * 0.08).toFixed(2) + 's');
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -4% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }

  var nav = $1('[data-nav]');
  if (nav) {
    var on = function () { nav.classList.toggle('stuck', window.scrollY > 8); };
    on(); addEventListener('scroll', on, { passive: true });
  }

  // visible(el, fn): calls fn(true/false) as the element enters / leaves the viewport
  function visible(el, fn, th) {
    if (!('IntersectionObserver' in window)) { fn(true); return; }
    new IntersectionObserver(function (es) { fn(es[es.length - 1].isIntersecting); }, { threshold: th || 0.2 }).observe(el);
  }

  // ---- theme scopes: phones in the hero and gallery start in the visitor's theme; the gallery can override it
  var heroPh = $1('.hero-ph'), gal = $1('[data-gal]');
  var sys = function () { return dark.matches ? 'dark' : 'light'; };
  var chosen = false;
  [heroPh, gal].forEach(function (e) { if (e) e.setAttribute('data-th', sys()); });
  if (gal) gal.setAttribute('data-acc', 'black');
  var syncBtns = function () {
    $('[data-set]', gal).forEach(function (b) {
      b.setAttribute('aria-pressed', String(gal.getAttribute('data-' + b.getAttribute('data-set')) === b.getAttribute('data-v')));
    });
  };
  if (gal) {
    syncBtns();
    gal.addEventListener('click', function (e) {
      var b = e.target.closest('[data-set]');
      if (!b) return;
      if (b.getAttribute('data-set') === 'th') chosen = true;
      gal.setAttribute('data-' + b.getAttribute('data-set'), b.getAttribute('data-v'));
      syncBtns();
    });
  }
  var onScheme = function () {
    if (gal && !chosen) { gal.setAttribute('data-th', sys()); syncBtns(); }
    if (heroPh) heroPh.setAttribute('data-th', sys());
  };
  if (dark.addEventListener) dark.addEventListener('change', onScheme); else dark.addListener(onScheme);

  // ---- gallery: arrows, mouse drag
  var track = $1('[data-track]');
  if (track) {
    $('[data-nav]').forEach(function (b) {
      b.addEventListener('click', function () {
        track.scrollBy({ left: +b.getAttribute('data-nav') * (track.clientWidth * 0.8), behavior: reduced ? 'auto' : 'smooth' });
      });
    });
    var down = null;
    track.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button === 0) down = { x: e.clientX, s: track.scrollLeft, m: false }; });
    addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - down.x;
      if (!down.m && Math.abs(dx) > 4) { down.m = true; track.classList.add('drag'); }
      if (down.m) track.scrollLeft = down.s - dx;
    });
    addEventListener('pointerup', function () { if (down) { down = null; track.classList.remove('drag'); } });
  }

  // ---- counters: only real numbers (languages, assignment types, platforms), counted up once when seen
  $('[data-count]').forEach(function (el) {
    var n = +el.getAttribute('data-count');
    if (reduced) return;
    var done = false;
    visible(el, function (v) {
      if (!v || done) return;
      done = true;
      var t0 = performance.now();
      (function f(t) {
        var k = clamp((t - t0) / 900, 0, 1);
        el.textContent = Math.round(n * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(f);
      })(t0);
    }, 0.6);
  });

  // ---- story: scroll progress 0..3 drives every phone/step/dot through the --p custom property.
  // CSS scroll-driven animations do it where supported (class sd); otherwise this rAF fallback sets --p.
  var story = $1('[data-story]');
  if (story) {
    if (window.CSS && CSS.supports && CSS.supports('animation-timeline: view()')) {
      story.classList.add('sd');
    } else {
      var live = false, tick = 0;
      var upd = function () {
        tick = 0;
        var r = story.getBoundingClientRect();
        // the CSS timeline honours scroll-padding-top (80px), so the fallback does too
        story.style.setProperty('--p', (clamp((80 - r.top) / Math.max(1, r.height - innerHeight + 80), 0, 1) * 3).toFixed(3));
      };
      var ask = function () { if (live && !tick) tick = requestAnimationFrame(upd); };
      visible(story, function (v) { live = v; ask(); }, 0);
      addEventListener('scroll', ask, { passive: true });
      addEventListener('resize', ask);
      upd();
    }
  }
  if (reduced) return;

  // ---- tilt: pointer-driven, subtle (+-6deg) with a soft specular highlight
  $('[data-tilt]').forEach(function (ph) {
    var gl = $1('.gl', ph);
    ph.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = ph.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp((e.clientY - r.top) / r.height, 0, 1);
      ph.style.transform = 'rotateX(' + ((0.5 - y) * 12).toFixed(2) + 'deg) rotateY(' + ((x - 0.5) * 12).toFixed(2) + 'deg)';
      gl.style.background = 'radial-gradient(circle at ' + (x * 100).toFixed(0) + '% ' + (y * 100).toFixed(0) + '%,rgba(255,255,255,.55),transparent 55%)';
      gl.style.opacity = '1';
    });
    ph.addEventListener('pointerleave', function () { ph.style.transform = ''; gl.style.opacity = '0'; });
  });

  // ---- hero chips: parallax on pointer and scroll
  var stage = $1('[data-stage]'), chips = $1('[data-chips]');
  if (stage && chips) {
    var mx = 0, my = 0, raf = 0, inView = true;
    var par = function () {
      raf = 0;
      chips.style.setProperty('--mx', mx.toFixed(3));
      chips.style.setProperty('--my', my.toFixed(3));
      chips.style.setProperty('--sy', Math.min(scrollY, 900));
    };
    var go = function () { if (inView && !raf) raf = requestAnimationFrame(par); };
    stage.addEventListener('pointermove', function (e) {
      var r = stage.getBoundingClientRect();
      mx = (e.clientX - r.left) / r.width * 2 - 1; my = (e.clientY - r.top) / r.height * 2 - 1; go();
    }, { passive: true });
    stage.addEventListener('pointerleave', function () { mx = my = 0; go(); });
    addEventListener('scroll', go, { passive: true });
    visible(stage, function (v) { inView = v; }, 0);
  }

  // ---- hero demo: a scripted touch session on one phone (about 19 s), paused off screen
  if (heroPh) {
    var ap = $1('.ap', heroPh), cur = $1('.cur', heroPh), tl = $1('[data-type]', heroPh);
    var gut = $('.gut i', heroPh), tests = $('.ts', heroPh), sum = $1('.sum', heroPh);
    var sws = $('.sw', heroPh), thl = $1('.th-l', heroPh), chipT = $1('.cf-tests'), mini = $1('.cf-sw .mini');
    var fullHtml = tl.innerHTML, toks = fullHtml.match(/<[^>]+>|[\s\S]/g);
    var timers = [], iv = 0, playing = false, STATES = ['s-drawer', 's-course', 's-scroll', 's-asg', 's-code', 's-tests', 's-toast', 's-menu', 's-panel'];
    var at = function (ms, f) { timers.push(setTimeout(f, ms)); };
    var st = function (c, on) { heroPh.classList.toggle(c, on); };
    var center = function (sel) { // target centre in app space (layout offsets ignore the tilt and slide transforms)
      var el = $1(sel, ap), x = 0, y = 0, w = el.offsetWidth, h = el.offsetHeight;
      for (var n = el; n && n !== ap; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
      return [x + w / 2, y + h / 2];
    };
    var mv = function (sel) { var c = center(sel); cur.style.transform = 'translate(' + c[0].toFixed(0) + 'px,' + c[1].toFixed(0) + 'px)'; };
    var tap = function (sel) { cur.classList.remove('tap'); void cur.offsetWidth; cur.classList.add('tap'); if (sel) $1(sel, ap).classList.add('hot'); };
    var lines = function (n) { gut.forEach(function (g, i) { g.style.opacity = i < n ? 1 : 0; }); };
    var typeCode = function () {
      var i = 0;
      ap.classList.add('typing');
      iv = setInterval(function () {
        i = Math.min(toks.length, i + 4);
        var h = toks.slice(0, i).join('');
        tl.innerHTML = h; lines(9 + (h.match(/\n/g) || []).length);
        if (i >= toks.length) { clearInterval(iv); ap.classList.remove('typing'); tl.innerHTML = fullHtml; }
      }, 40);
    };
    var flip = function (i) { sws[i].classList.remove('on'); if (i === 0) mini.classList.remove('on'); };
    var reset = function () {
      timers.forEach(clearTimeout); timers = []; clearInterval(iv);
      heroPh.classList.add('nt');
      STATES.concat(['cut']).forEach(function (c) { heroPh.classList.remove(c); });
      $('.hot', heroPh).forEach(function (e) { e.classList.remove('hot'); });
      ap.classList.remove('typing'); tl.innerHTML = ''; lines(9);
      tests.forEach(function (t) { t.classList.remove('ok'); }); sum.classList.remove('on');
      sws.forEach(function (s) { s.classList.add('on'); }); mini.classList.add('on');
      heroPh.setAttribute('data-th', sys()); thl.textContent = sys() === 'dark' ? 'Dark' : 'Light';
      cur.classList.remove('on', 'tap'); cur.style.transform = 'translate(300px,740px)';
      chipT.classList.remove('on');
      void heroPh.offsetWidth;
      timers.push(setTimeout(function () { heroPh.classList.remove('nt'); }, 60));
    };
    var script = [
      [500, function () { cur.classList.add('on'); mv('.v-home .tb-menu'); }],
      [1200, function () { tap(); }],
      [1300, function () { st('s-drawer', 1); }],
      [1900, function () { mv('.dr-c1'); }],
      [2500, function () { tap('.dr-c1'); }],
      [2750, function () { st('s-drawer', 0); st('s-course', 1); }],
      [3300, function () { st('s-scroll', 1); }],
      [3600, function () { mv('.tg-asg'); }],
      [4300, function () { tap(); st('s-asg', 1); }],
      [4700, function () { mv('.asg-lab4'); }],
      [5300, function () { tap('.asg-lab4'); }],
      [5550, function () { st('s-code', 1); }],
      [6100, function () { mv('.v-code .ed'); typeCode(); }],
      [8100, function () { mv('.rb-run'); }],
      [8800, function () { tap(); st('s-tests', 1); }],
      [9000, function () { tests[0].classList.add('ok'); }],
      [9300, function () { tests[1].classList.add('ok'); }],
      [9600, function () { tests[2].classList.add('ok'); }],
      [9900, function () { tests[3].classList.add('ok'); }],
      [10200, function () { tests[4].classList.add('ok'); sum.classList.add('on'); chipT.classList.add('on'); }],
      [10600, function () { mv('.rb-sub'); }],
      [11300, function () { tap(); st('s-toast', 1); }],
      [12400, function () { st('s-toast', 0); mv('.v-code .tb-more'); }],
      [13000, function () { tap('.v-code .tb-more'); st('s-menu', 1); }],
      [13500, function () { mv('.mn-set'); }],
      [14100, function () { tap('.mn-set'); }],
      [14350, function () { st('s-menu', 0); st('s-panel', 1); }],
      [14900, function () { mv('.pn-t1 .sw'); }],
      [15500, function () { tap(); flip(0); }],
      [15800, function () { mv('.pn-t2 .sw'); }],
      [16300, function () { tap(); flip(1); }],
      [16900, function () { heroPh.setAttribute('data-th', sys() === 'dark' ? 'light' : 'dark'); thl.textContent = sys() === 'dark' ? 'Light' : 'Dark'; }],
      [18700, function () { st('cut', 1); cur.classList.remove('on'); }],
      [19200, function () { reset(); loop(); }]
    ];
    var loop = function () { if (!playing) return; script.forEach(function (s) { at(s[0], s[1]); }); };
    var fullStatic = function () { tl.innerHTML = fullHtml; lines(14); };
    var start = function () { if (playing || document.hidden) return; playing = true; reset(); at(300, loop); };
    var stop = function () { playing = false; reset(); };
    visible(heroPh, function (v) { if (v) start(); else if (playing) stop(); }, 0.35);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && playing) stop();
      else if (!document.hidden) { var r = heroPh.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) start(); }
    });
    void fullStatic;
  }
})();

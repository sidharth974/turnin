// Scroll reveal (fade + 12px rise, staggered 60ms) and a hairline under the nav once scrolled.
// Everything degrades to a static page without JavaScript or with reduced motion.
(function () {
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var els = document.querySelectorAll('.reveal');
  if (reduced || !('IntersectionObserver' in window)) {
    els.forEach(function (e) { e.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (es) {
      var n = 0;
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.style.setProperty('--d', (n++ * 0.06).toFixed(2) + 's');
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -4% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }
  var nav = document.querySelector('[data-nav]');
  if (nav) {
    var on = function () { nav.classList.toggle('stuck', window.scrollY > 8); };
    on(); addEventListener('scroll', on, { passive: true });
  }
})();

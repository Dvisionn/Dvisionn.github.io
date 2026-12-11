(function () {
  var head = document.querySelector('.head');
  if (head) {
    var onScroll = function () { head.classList.toggle('stuck', window.scrollY > 8); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) {
    document.querySelectorAll('video[autoplay]').forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); });
  }

  /* work index: hovering or focusing a project swaps the large preview */
  var stage = document.querySelector('.stage');
  if (stage) {
    var imgs = stage.querySelectorAll('img');
    var capT = stage.querySelector('[data-cap-t]');
    var capY = stage.querySelector('[data-cap-y]');
    var links = document.querySelectorAll('.index li a');
    var show = function (i) {
      imgs.forEach(function (im, j) { im.classList.toggle('on', j === i); });
      links.forEach(function (a, j) { a.classList.toggle('on', j === i); });
      var a = links[i];
      if (a && capT) { capT.textContent = a.dataset.note; capY.textContent = a.dataset.year; }
    };
    links.forEach(function (a, i) {
      a.addEventListener('mouseenter', function () { show(i); });
      a.addEventListener('focus', function () { show(i); });
    });
    show(0);
    document.querySelector('.index ol').addEventListener('mouseleave', function () {
      links.forEach(function (a) { a.classList.remove('on'); });
    });
  }

  /* detail rail: previous / next buttons and arrow keys */
  var rail = document.querySelector('.rail');
  if (rail) {
    var step = function (dir) {
      var f = rail.querySelector('figure');
      var w = f ? f.getBoundingClientRect().width + 24 : 320;
      rail.scrollBy({ left: dir * w, behavior: reduce ? 'auto' : 'smooth' });
    };
    document.querySelectorAll('[data-rail]').forEach(function (b) {
      b.addEventListener('click', function () { step(+b.dataset.rail); });
    });
    var prev = document.querySelector('.rail-btn.prev');
    var next = document.querySelector('.rail-btn.next-btn');
    var ends = function () {
      var max = rail.scrollWidth - rail.clientWidth - 4;
      if (prev) prev.hidden = rail.scrollLeft <= 4;
      if (next) next.hidden = rail.scrollLeft >= max;
    };
    rail.addEventListener('scroll', ends, { passive: true });
    window.addEventListener('resize', ends);
    ends();
    rail.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    });
  }


  /* footer email: copy to clipboard instead of opening a mail app */
  var mail = document.querySelector('.contact .big');
  if (mail) {
    var addr = mail.textContent.trim();
    var tip = document.createElement('span');
    tip.className = 'copied';
    tip.setAttribute('role', 'status');
    tip.setAttribute('aria-live', 'polite');
    mail.insertAdjacentElement('afterend', tip);
    mail.setAttribute('title', 'Click to copy');
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = addr; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      return ok;
    };
    var shown;
    var say = function (msg) {
      tip.textContent = msg; tip.classList.add('on');
      clearTimeout(shown); shown = setTimeout(function () { tip.classList.remove('on'); }, 2200);
    };
    mail.addEventListener('click', function (e) {
      e.preventDefault();
      var done = function () { say('Email copied to clipboard'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(addr).then(done, function () { fallback() ? done() : (window.location.href = 'mailto:' + addr); });
      } else if (fallback()) { done(); } else { window.location.href = 'mailto:' + addr; }
    });
  }

  var items = document.querySelectorAll('.rv');
  if (!('IntersectionObserver' in window) || reduce) {
    items.forEach(function (el) { el.classList.add('in'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      io.unobserve(en.target);
    });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
  items.forEach(function (el) { io.observe(el); });
})();

/* Portfolio behaviour: entrances, nav state, the steps gallery, and project sheets
   that follow the finger (springs, velocity hand-off, momentum projection, rubber-banding). */
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- A spring in Apple's terms: damping ratio and response ----------
     Starts from the current value and velocity, so it can be interrupted at any frame. */
  function spring(opts) {
    var to = opts.to, x = opts.from, v = opts.velocity || 0;
    var response = opts.response || 0.38, damping = opts.damping == null ? 1 : opts.damping;
    var k = Math.pow((2 * Math.PI) / response, 2);    // stiffness, mass 1
    var c = (4 * Math.PI * damping) / response;        // damping coefficient
    var last = performance.now(), raf = 0, done = false;

    function step(now) {
      var dt = Math.min(0.032, (now - last) / 1000); last = now;
      for (var i = 0; i < 4; i++) { var h = dt / 4; var a = -k * (x - to) - c * v; v += a * h; x += v * h; }
      if (Math.abs(x - to) < 0.5 && Math.abs(v) < 20) { x = to; v = 0; done = true; }
      opts.onUpdate(x);
      if (done) { if (opts.onDone) opts.onDone(); return; }
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    return { stop: function () { cancelAnimationFrame(raf); return { x: x, v: v }; } };
  }

  // Where a flick would come to rest (Apple's projection, exponential decay)
  function project(velocity, rate) {
    rate = rate || 0.99;
    return ((velocity / 1000) * rate) / (1 - rate);
  }

  // Past a boundary the sheet follows less and less: real things slow before they stop
  function rubberband(overshoot, dimension) {
    var c = 0.55;
    return (overshoot * dimension * c) / (dimension + c * Math.abs(overshoot));
  }

  /* ---------- Entrances ---------- */
  function initReveal() {
    var els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) return;
    // Content is hidden for its entrance only once this script runs, so a failed script hides nothing
    document.documentElement.classList.add('reveal-on');
    var io = new IntersectionObserver(function (entries) {
      var shown = entries.filter(function (e) { return e.isIntersecting; });
      shown.forEach(function (e, i) {
        var el = e.target;
        el.style.transitionDelay = reduce ? '0ms' : Math.min(i, 4) * 70 + 'ms';
        el.classList.add('in');
        io.unobserve(el);
        // Once settled, hand the element back to its own transitions, so press feedback stays instant
        el.addEventListener('transitionend', function done(ev) {
          if (ev.target !== el || ev.propertyName !== 'opacity') return;
          el.removeEventListener('transitionend', done);
          el.classList.remove('reveal', 'in');
          el.style.transitionDelay = '';
        });
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ---------- Nav: where am I ---------- */
  function initNav() {
    if (!('IntersectionObserver' in window)) return;
    var links = {};
    document.querySelectorAll('.gnav-links a').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        Object.keys(links).forEach(function (k) { links[k].removeAttribute('aria-current'); });
        // Sections inside the case study carry data-nav="forge", so its link stays lit through all of them
        var a = links[e.target.dataset.nav || e.target.id];
        if (a) a.setAttribute('aria-current', 'location');
      });
    }, { rootMargin: '-45% 0px -54% 0px' });
    document.querySelectorAll('main > section').forEach(function (s) { io.observe(s); });

    // The bar's material follows what is under it: dark over black sections, light elsewhere
    var nav = document.querySelector('.gnav');
    var under = new Set();
    var io2 = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) under.add(e.target); else under.delete(e.target); });
      nav.classList.toggle('on-dark', under.size > 0);
    }, { rootMargin: '0px 0px -95% 0px' });
    document.querySelectorAll('main > section.dark').forEach(function (s) { io2.observe(s); });
  }

  /* ---------- Gallery: native momentum scroll, dots and paddles that track it ---------- */
  function initGallery() {
    var track = document.getElementById('track');
    if (!track) return;
    var slides = track.querySelectorAll('.slide');
    var dots = document.querySelectorAll('.dot');
    var prev = document.querySelector('.paddle[data-dir="-1"]');
    var next = document.querySelector('.paddle[data-dir="1"]');

    // A spacer after the last slide (CSS) lets every slide rest at the left edge, so each dot has its own stop
    function maxScroll() { return Math.max(0, track.scrollWidth - track.clientWidth); }
    function stepWidth() { return slides.length > 1 ? slides[1].offsetLeft - slides[0].offsetLeft : track.clientWidth; }
    function index() { return Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / stepWidth()))); }
    function go(i) {
      i = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({ left: i * stepWidth(), behavior: reduce ? 'auto' : 'smooth' });
    }
    function sync() {
      var i = index(), max = maxScroll() - 2;
      dots.forEach(function (d, n) { d.setAttribute('aria-current', String(n === i)); });
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= max;
    }

    prev.addEventListener('click', function () { go(index() - 1); });
    next.addEventListener('click', function () { go(index() + 1); });
    dots.forEach(function (d, n) { d.addEventListener('click', function () { go(n); }); });
    track.addEventListener('scroll', function () { requestAnimationFrame(sync); }, { passive: true });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(index() + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(index() - 1); }
    });
    window.addEventListener('resize', sync);
    sync();
  }

  /* ---------- Sheets ---------- */
  function initSheets() {
    var opener = null;

    function Sheet(host) {
      var sheet = host.querySelector('.sheet');
      var body = host.querySelector('.sheet-body');
      var y = 0, h = 1, anim = null, drag = null;

      function render(val) {
        y = val;
        sheet.style.setProperty('--y', y + 'px');
        host.style.setProperty('--p', Math.max(0, Math.min(1, 1 - y / h)).toFixed(3));
      }
      function stop() { if (anim) { var s = anim.stop(); anim = null; return s; } return { x: y, v: 0 }; }

      function open() {
        opener = document.activeElement;
        host.showModal();
        document.documentElement.style.overflow = 'hidden';
        body.scrollTop = 0;
        h = sheet.offsetHeight;
        if (reduce) { render(0); return; }
        render(h);
        // Opened by a tap, not a throw: critically damped, no bounce
        anim = spring({ from: h, to: 0, response: 0.42, damping: 1, onUpdate: render });
      }

      function close(velocity, then) {
        var s = stop();
        function finish() {
          host.close();
          document.documentElement.style.overflow = '';
          if (then) then(); else if (opener && opener.focus) opener.focus();
        }
        if (reduce) { render(h); finish(); return; }
        // It leaves the way it came: back down, carrying the finger's speed
        anim = spring({ from: s.x, to: h, velocity: velocity || s.v, response: 0.34, damping: 1, onUpdate: render, onDone: finish });
      }

      function settle(velocity) {
        if (reduce) { render(0); return; }
        // A thrown sheet that springs back may overshoot a little; a placed one does not
        var damping = Math.abs(velocity) > 300 ? 0.8 : 1;
        anim = spring({ from: y, to: 0, velocity: velocity, response: 0.3, damping: damping, onUpdate: render });
      }

      /* Drag: from the grabber, or from the content when it is scrolled to the top */
      sheet.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        if (e.target.closest('a, button, input, code')) return;
        var onBody = body.contains(e.target);
        if (onBody && (body.scrollTop > 0 || e.pointerType !== 'mouse')) return;
        var s = stop();                       // grab it mid-flight, from where it is now
        h = sheet.offsetHeight;
        drag = { id: e.pointerId, offset: e.clientY - s.x, startY: e.clientY, moved: false, hist: [{ t: e.timeStamp, y: s.x }] };
        try { sheet.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone: drag still tracks while inside */ }
      });
      sheet.addEventListener('pointermove', function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved && Math.abs(e.clientY - drag.startY) < 6) return;   // a little hysteresis
        drag.moved = true;
        var raw = e.clientY - drag.offset;
        render(raw < 0 ? -rubberband(-raw, h) : raw);                       // 1:1, resisting above the top
        drag.hist.push({ t: e.timeStamp, y: y });
        if (drag.hist.length > 6) drag.hist.shift();
      });
      function release(e) {
        if (!drag || e.pointerId !== drag.id) return;
        var hist = drag.hist, moved = drag.moved; drag = null;
        if (!moved) { if (y !== 0) settle(0); return; }
        var a = hist[0], b = hist[hist.length - 1];
        var dt = (b.t - a.t) / 1000;
        var v = dt > 0 ? (b.y - a.y) / dt : 0;                              // px per second
        // Decide from where the gesture is going, not where it let go
        if (y + project(v) > h * 0.45) close(v); else settle(v);
      }
      sheet.addEventListener('pointerup', release);
      sheet.addEventListener('pointercancel', release);

      host.querySelectorAll('[data-close]').forEach(function (el) { el.addEventListener('click', function () { close(0); }); });
      host.addEventListener('cancel', function (e) { e.preventDefault(); close(0); });   // Escape
      // A footnote link inside a sheet: close the sheet first, then go to the source in the footer
      host.addEventListener('click', function (e) {
        var fn = e.target.closest('a.fn');
        if (!fn) return;
        e.preventDefault();
        var target = document.querySelector(fn.getAttribute('href'));
        close(0, function () {
          if (!target) return;
          history.replaceState(null, '', fn.getAttribute('href'));
          target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
          target.setAttribute('tabindex', '-1');
          target.focus({ preventScroll: true });
        });
      });

      return { open: open };
    }

    var sheets = {};
    document.querySelectorAll('.sheet-host').forEach(function (host) { sheets[host.id] = new Sheet(host); });
    document.querySelectorAll('[data-sheet]').forEach(function (btn) {
      btn.addEventListener('click', function () { var s = sheets[btn.dataset.sheet]; if (s) s.open(); });
    });
  }

  /* ---------- Citation cards: point at a marker to preview its source ----------
     The marker stays a link to the footnote; the card is a preview on top of that.
     It waits a moment on hover (so passing the pointer over text opens nothing), opens at once
     on keyboard focus, grows from its marker, and the next card opens at once while one is up. */
  function initCiteCards() {
    var markers = document.querySelectorAll('a.fn');
    if (!markers.length) return;

    var card = document.createElement('div');
    card.className = 'fn-card';
    card.id = 'fn-card';
    card.setAttribute('role', 'tooltip');
    card.hidden = true;
    document.body.appendChild(card);

    var current = null, openTimer = 0, closeTimer = 0, warmUntil = 0;
    var OPEN_DELAY = 140, CLOSE_DELAY = 220, WARM = 600;

    function fill(marker) {
      var src = document.querySelector(marker.getAttribute('href'));
      if (!src) return false;
      var copy = src.cloneNode(true);
      copy.removeAttribute('id');
      copy.querySelectorAll('.back').forEach(function (b) { b.remove(); });
      card.innerHTML = '';
      var num = document.createElement('span');
      num.className = 'fn-card-num';
      num.textContent = 'Source ' + marker.getAttribute('href').replace('#fn-', '');
      var body = document.createElement('p');
      body.className = 'fn-card-body';
      body.innerHTML = copy.innerHTML.trim();
      // A tooltip holds no Tab stops: the same link waits in the footnote the marker points to
      body.querySelectorAll('a').forEach(function (a) { a.setAttribute('tabindex', '-1'); });
      card.appendChild(num);
      card.appendChild(body);
      return true;
    }

    function place(marker) {
      var r = marker.getBoundingClientRect();
      var vw = document.documentElement.clientWidth, vh = window.innerHeight;
      var w = card.offsetWidth, h = card.offsetHeight, gap = 10, edge = 12, navH = 56;
      var above = r.top - gap - h > navH;               // prefer above, so the card points at its line
      var top = above ? r.top - gap - h : r.bottom + gap;
      if (!above && top + h > vh - edge) top = Math.max(navH, vh - edge - h);
      var left = Math.min(Math.max(edge, r.left + r.width / 2 - w / 2), vw - w - edge);
      card.style.left = left + 'px';
      card.style.top = top + 'px';
      // It grows out of the marker that opened it
      card.style.transformOrigin = (r.left + r.width / 2 - left) + 'px ' + (above ? '100%' : '0%');
    }

    function show(marker, instant) {
      clearTimeout(closeTimer);
      if (current === marker && !card.hidden) return;
      if (!fill(marker)) return;
      // Inside a sheet the card must live in the sheet's top layer to be seen
      var layer = marker.closest('dialog') || document.body;
      if (card.parentNode !== layer) layer.appendChild(card);
      if (current) current.removeAttribute('aria-describedby');
      current = marker;
      marker.setAttribute('aria-describedby', 'fn-card');
      card.classList.toggle('instant', !!instant);
      card.classList.remove('on');
      card.hidden = false;
      place(marker);
      void card.offsetWidth;                            // start the entrance from the resting state
      card.classList.add('on');
    }

    function hide() {
      clearTimeout(openTimer);
      if (card.hidden) return;
      warmUntil = performance.now() + WARM;
      card.classList.remove('on');
      if (current) current.removeAttribute('aria-describedby');
      current = null;
      setTimeout(function () { if (!card.classList.contains('on')) card.hidden = true; }, 160);
    }

    function scheduleShow(marker) {
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
      var warm = !card.hidden || performance.now() < warmUntil;
      if (warm) { show(marker, true); return; }
      openTimer = setTimeout(function () { show(marker, false); }, OPEN_DELAY);
    }
    function scheduleHide() {
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
      closeTimer = setTimeout(hide, CLOSE_DELAY);       // time to move the pointer into the card
    }

    var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    markers.forEach(function (m) {
      m.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' || finePointer.matches) scheduleShow(m); });
      m.addEventListener('pointerleave', scheduleHide);
      m.addEventListener('focus', function () { if (m.matches(':focus-visible')) show(m, true); });
      m.addEventListener('blur', function (e) { if (!card.contains(e.relatedTarget)) scheduleHide(); });
      m.addEventListener('click', hide);                // the link still goes to the footnote
    });
    card.addEventListener('pointerenter', function () { clearTimeout(closeTimer); });
    card.addEventListener('pointerleave', scheduleHide);
    card.addEventListener('focusout', function (e) { if (!card.contains(e.relatedTarget) && e.relatedTarget !== current) scheduleHide(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !card.hidden) {
        var m = current; hide();
        if (m && card.contains(document.activeElement)) m.focus();
        e.preventDefault();                             // Escape closes the card first, not the sheet under it
        e.stopPropagation();
      }
    }, true);
    // Any scroll (the page or a sheet) moves the marker away, so the card closes
    document.addEventListener('scroll', function () { if (!card.hidden) hide(); }, { passive: true, capture: true });
    window.addEventListener('resize', hide);
  }

  initReveal();
  initNav();
  initGallery();
  initSheets();
  initCiteCards();
})();

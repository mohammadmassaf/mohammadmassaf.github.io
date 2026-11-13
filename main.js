/* Portfolio behaviour: theme switch, citation cards, project details, pipeline reveal. */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Theme ---------- */
  function initTheme() {
    var btn = document.getElementById('theme-switch');
    if (!btn) return;

    function label() {
      btn.textContent = root.getAttribute('data-theme') === 'light' ? 'Dark mode' : 'Light mode';
    }

    btn.hidden = false;
    label();
    btn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) { /* storage blocked: the switch still works */ }
      label();
    });
  }

  /* ---------- Citation cards ---------- */
  function isPlaceholder(value) {
    return typeof value === 'string' && value.indexOf('{{') === 0;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function buildCard(src, marker) {
    var kind = marker.dataset.kind || src.kind;
    var title = marker.dataset.title || src.title;
    var note = marker.dataset.note !== undefined ? marker.dataset.note : src.note;
    var url = marker.dataset.url || src.url;
    var linkLabel = marker.dataset.url
      ? marker.dataset.url.replace(/^https?:\/\//, '')
      : (src.label || src.url);

    var card = el('span', 'cite-card');
    card.setAttribute('role', 'note');
    card.appendChild(el('span', 'cite-k', kind));
    card.appendChild(el('span', 'cite-t', title));
    if (note) card.appendChild(el('span', 'cite-n', note));

    // No url: the card has no link line. An unfilled placeholder stays visible but is not a link.
    if (!url) {
      card.style.paddingBottom = '14px';
    } else if (isPlaceholder(url)) {
      card.appendChild(el('span', 'cite-u', linkLabel));
    } else {
      var a = el('a', 'cite-u', linkLabel);
      a.href = url;
      if (/^https?:/.test(url)) { a.target = '_blank'; a.rel = 'noopener'; }
      card.appendChild(a);
    }

    marker.setAttribute('aria-label', 'Source ' + src.id + ', ' + kind.toLowerCase() + ': ' + title);
    marker.setAttribute('aria-expanded', 'false');
    return card;
  }

  function closeAll(except) {
    document.querySelectorAll('.cite.is-open').forEach(function (c) {
      if (c === except) return;
      c.classList.remove('is-open');
      var m = c.querySelector('.cite-m');
      if (m) m.setAttribute('aria-expanded', 'false');
    });
  }

  function initCiteBehaviour() {
    // Tap or click toggles a card. Hover and focus also open it through CSS.
    document.addEventListener('click', function (e) {
      var marker = e.target.closest('.cite-m');
      if (marker) {
        var cite = marker.closest('.cite');
        var open = !cite.classList.contains('is-open');
        closeAll(cite);
        cite.classList.remove('is-dismissed');
        cite.classList.toggle('is-open', open);
        marker.setAttribute('aria-expanded', String(open));
        if (!open) cite.classList.add('is-dismissed');
        return;
      }
      if (!e.target.closest('.cite-card')) closeAll(null);
    });

    // Escape closes the card and returns focus to its marker.
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var cite = document.activeElement && document.activeElement.closest('.cite');
      cite = cite || document.querySelector('.cite.is-open') || document.querySelector('.cite:hover');
      if (!cite) return;
      closeAll(null);
      cite.classList.add('is-dismissed');
      // A card opened by hover has no focus to return.
      var m = cite.querySelector('.cite-m');
      if (m && cite.contains(document.activeElement)) m.focus();
    });

    // A dismissed card can open again once focus or the pointer leaves it.
    document.addEventListener('focusout', function (e) {
      var cite = e.target.closest && e.target.closest('.cite');
      if (cite && !cite.contains(e.relatedTarget)) {
        cite.classList.remove('is-dismissed');
        if (cite.classList.contains('is-open') && e.relatedTarget) closeAll(null);
      }
    });
    document.querySelectorAll('.cite').forEach(function (cite) {
      cite.addEventListener('mouseleave', function () { cite.classList.remove('is-dismissed'); });
    });
  }

  function initCitations() {
    var markers = document.querySelectorAll('.cite-m[data-cite]');
    if (!markers.length) return;

    fetch('citations.json')
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        var byId = {};
        data.sources.forEach(function (s) { byId[s.id] = s; });
        markers.forEach(function (marker) {
          var src = byId[marker.dataset.cite];
          if (!src) return;
          marker.textContent = '[' + src.id + ']';
          marker.insertAdjacentElement('afterend', buildCard(src, marker));
        });
      })
      .catch(function (err) {
        console.warn('Citation cards need citations.json over http(s). Open the site through a local server.', err);
      });

    initCiteBehaviour();
  }

  /* ---------- Project details ---------- */
  function initProjects() {
    var buttons = document.querySelectorAll('[data-open]');
    if (!buttons.length) return;

    function select(id) {
      document.querySelectorAll('[data-panel]').forEach(function (p) {
        p.hidden = p.dataset.panel !== id;
      });
      document.querySelectorAll('[data-project]').forEach(function (c) {
        c.classList.toggle('is-open', c.dataset.project === id);
      });
      buttons.forEach(function (b) {
        b.setAttribute('aria-expanded', String(b.dataset.open === id));
      });
    }

    buttons.forEach(function (b) {
      b.addEventListener('click', function () { select(b.dataset.open); });
    });
    select('study');
  }

  /* ---------- Pipeline reveal ---------- */
  function initPipeline() {
    var pipe = document.getElementById('pipe');
    if (!pipe || reduceMotion || !('IntersectionObserver' in window)) return;

    // Skip the reveal if the row is already on screen at load.
    var rect = pipe.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) return;

    pipe.classList.add('is-armed');
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        pipe.classList.add('is-in');
        io.disconnect();
      }
    }, { threshold: 0.15 });
    io.observe(pipe);
  }

  initTheme();
  initCitations();
  initProjects();
  initPipeline();
})();

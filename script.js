// Theme toggle: respects system preference by default, remembers a manual
// override in localStorage. Safe to no-op if storage is unavailable.
(function () {
  var root = document.documentElement;
  var STORAGE_KEY = 'theme';

  function getStored() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }
  function setStored(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch (e) { /* ignore */ }
  }

  var stored = getStored();
  if (stored === 'light' || stored === 'dark') {
    root.setAttribute('data-theme', stored);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var toggle = document.querySelector('.theme-toggle');
    if (toggle) {
      toggle.addEventListener('click', function () {
        var current = root.getAttribute('data-theme');
        var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        var effectiveCurrent = current || (prefersDark ? 'dark' : 'light');
        var next = effectiveCurrent === 'dark' ? 'light' : 'dark';
        root.setAttribute('data-theme', next);
        setStored(next);
      });
    }

    initTabs();
    initScrollReveal();
    initBackToTop();
    initZoom();
  });

  // ---------- Enlarge pictures ----------
  // Every app picture on a project page (the one at the top and the ones in the design story)
  // gets a magnifier button in its corner, and the picture itself can be clicked too. It opens
  // large in a <dialog>, over a dark backdrop, with its caption and a link to the full-size file.
  // Esc, the close button or a click beside the picture closes it, and focus goes back to the
  // button. The light and dark versions of a picture share one button: it opens the one shown.
  // A frame with two pictures side by side (.media-pair: Note Organizer's window and phone) is two
  // frames, one per picture, so each keeps its own light/dark pair and its own button.
  function initZoom() {
    var frames = Array.prototype.slice.call(document.querySelectorAll('.detail-media:not(.media-pair), .media-pair > div, .case-figure'))
      .filter(function (f) { return f.querySelector('img'); });
    if (!frames.length || typeof HTMLDialogElement !== 'function') return;

    function make(tag, cls, attrs) {
      var el = document.createElement(tag);
      el.className = cls;
      Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
      return el;
    }
    var dialog = make('dialog', 'zoom-dialog', { 'aria-label': 'Enlarged picture' });
    var closeBtn = make('button', 'zoom-close', { type: 'button', 'aria-label': 'Close' });
    closeBtn.textContent = '×';
    var big = make('img', 'zoom-img');          // its src is set each time it opens
    var caption = make('p', 'zoom-caption');
    var full = make('a', 'zoom-full', { target: '_blank', rel: 'noopener' });
    full.textContent = 'Open full size';
    [closeBtn, big, caption, full].forEach(function (el) { dialog.appendChild(el); });
    document.body.appendChild(dialog);
    var opener = null;

    // As large as the window allows, but at most twice the file's own size, so a small picture
    // isn't shown smaller than on the page and a big one isn't blown up until it blurs.
    function fit() {
      var nw = big.naturalWidth, nh = big.naturalHeight;
      if (!nw || !nh) return;
      var room = caption.hidden ? 124 : 170;   // the close button, the full-size link and the caption, if any
      var scale = Math.min(Math.min(window.innerWidth * 0.96, 1800) / nw, (window.innerHeight - room) / nh, 2);
      big.style.width = Math.round(nw * scale) + 'px';
    }
    big.addEventListener('load', fit);
    window.addEventListener('resize', function () { if (dialog.open) fit(); });

    function open(imgs, figcaption, btn) {
      var shown = imgs.filter(function (im) { return im.getClientRects().length > 0; })[0] || imgs[0];
      var src = shown.currentSrc || shown.src;
      caption.textContent = figcaption ? figcaption.textContent.trim() : '';
      caption.hidden = !figcaption;
      big.style.width = '';
      big.src = src;
      big.alt = shown.alt;
      full.href = src;
      if (big.complete) fit();
      opener = btn;
      document.documentElement.classList.add('zoom-open');
      dialog.showModal();
    }
    function close() { if (dialog.open) dialog.close(); }

    dialog.addEventListener('close', function () {
      document.documentElement.classList.remove('zoom-open');
      if (opener) opener.focus({ preventScroll: true });
    });
    closeBtn.addEventListener('click', close);
    // A click on the backdrop or beside the picture closes; on the picture or its link it doesn't.
    dialog.addEventListener('click', function (e) {
      if (e.target !== big && e.target !== full && e.target !== caption) close();
    });

    frames.forEach(function (frame) {
      var imgs = Array.prototype.slice.call(frame.querySelectorAll('img'));
      var wrap = document.createElement('span');
      wrap.className = 'zoom-wrap';
      imgs[0].parentNode.insertBefore(wrap, imgs[0]);
      imgs.forEach(function (im) { wrap.appendChild(im); });
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'zoom-btn';
      btn.setAttribute('aria-label', 'Enlarge picture');
      // The magnifier icon, drawn with the same stroke style as the site's other icons.
      var NS = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(NS, 'svg');
      [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'],
       ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]
        .forEach(function (a) { svg.setAttribute(a[0], a[1]); });
      var lens = document.createElementNS(NS, 'circle');
      lens.setAttribute('cx', '11'); lens.setAttribute('cy', '11'); lens.setAttribute('r', '7');
      var marks = document.createElementNS(NS, 'path');
      marks.setAttribute('d', 'M21 21l-4.35-4.35M11 8v6M8 11h6');
      svg.appendChild(lens); svg.appendChild(marks);
      btn.appendChild(svg);
      wrap.appendChild(btn);
      var figcaption = frame.querySelector('figcaption');
      btn.addEventListener('click', function () { open(imgs, figcaption, btn); });
      imgs.forEach(function (im) {
        im.addEventListener('click', function () { open(imgs, figcaption, btn); });
      });
    });
  }

  // ---------- Back to top ----------
  // Shown only on a page at least two screens tall, after half a screen of scrolling (at the top,
  // or on a short page, it would only be in the way). Checked again on scroll, resize and any
  // change in the page's height (switching between About me and Portfolio changes it). A click
  // scrolls up (instantly with reduced motion), without touching the address, so the tab stays,
  // and puts keyboard focus on the first link in the header.
  function initBackToTop() {
    var btn = document.getElementById('toTop');
    if (!btn) return;
    function shouldShow(y, vh, ph) { return ph >= vh * 2 && y >= vh / 2; }
    var queued = false;
    function update() {
      queued = false;
      btn.classList.toggle('is-shown', shouldShow(window.scrollY, window.innerHeight, document.documentElement.scrollHeight));
    }
    function queue() {
      if (!queued) { queued = true; window.requestAnimationFrame(update); }
    }
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    if ('ResizeObserver' in window) new ResizeObserver(queue).observe(document.body);
    btn.addEventListener('click', function () {
      var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      var first = document.querySelector('.site-header a');
      if (first) first.focus({ preventScroll: true });
    });
    update();
  }

  // ---------- Tabs (About me / Portfolio) ----------
  function initTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab-btn'));
    if (!tabs.length) return;

    function activate(name, updateHash) {
      tabs.forEach(function (btn) {
        var isActive = btn.dataset.tab === name;
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
      document.querySelectorAll('.tab-panel').forEach(function (panel) {
        panel.hidden = panel.id !== 'panel-' + name;
      });
      if (updateHash) {
        history.replaceState(null, '', '#' + name);
      }
    }

    tabs.forEach(function (btn) {
      btn.addEventListener('click', function () { activate(btn.dataset.tab, true); });
    });

    // Lets same-page links like <a href="#portfolio"> switch tabs too,
    // not just the tab buttons themselves or a fresh page load.
    window.addEventListener('hashchange', function () {
      var name = (location.hash || '').replace('#', '');
      if (tabs.some(function (t) { return t.dataset.tab === name; })) {
        activate(name, false);
      }
    });

    var DEFAULT_TAB = 'about';
    var initial = (location.hash || '').replace('#', '');
    var valid = tabs.some(function (t) { return t.dataset.tab === initial; });
    activate(valid ? initial : DEFAULT_TAB, false);
  }

  // ---------- Subtle scroll-reveal for project rows ----------
  // Rows are fully visible by default. Only once we know JS + IntersectionObserver
  // both work do we opt a row into the fade-up animation - and even then, a
  // timeout safety net guarantees every row ends up visible no matter what.
  function initScrollReveal() {
    var rows = Array.prototype.slice.call(document.querySelectorAll('.project-row'));
    if (!rows.length || !('IntersectionObserver' in window)) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    rows.forEach(function (r) { r.classList.add('reveal'); });

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry, i) {
        if (entry.isIntersecting) {
          var el = entry.target;
          setTimeout(function () { el.classList.add('is-visible'); }, i * 40);
          io.unobserve(el);
        }
      });
    }, { threshold: 0.12 });

    rows.forEach(function (r) { io.observe(r); });

    // Safety net: force every row visible after 2s, in case a row never
    // intersects (e.g. automated rendering, odd viewport, observer quirks).
    setTimeout(function () {
      rows.forEach(function (r) { r.classList.add('is-visible'); });
    }, 2000);
  }
})();

/* justinemond.com: The Stack. Progressive enhancement only: without this file the
   page still shows every book (titles on the slabs, verdicts in the markup) and the
   plain list is one link away. */
(function () {
  'use strict';

  // Old homepage anchors now live on /list/.
  var LEGACY = new Set(['books', 'current', 'hits', 'lists', 'abandoned']);
  var h0 = location.hash.slice(1);
  if (LEGACY.has(h0)) { location.replace('/list/#' + h0); return; }

  var card = document.getElementById('card');
  if (!card) return;
  card.classList.add('is-enhanced');
  var q = function (sel) { return card.querySelector(sel); };
  var els = {
    tag: q('.card__tag'), title: q('.card__title'), sub: q('.card__sub'), by: q('.card__by'),
    note: q('.card__note'), cover: q('.card__cover'), hit: q('.card__hit'), close: q('.card__close')
  };
  var slabs = Array.prototype.slice.call(document.querySelectorAll('.slab'));
  var pile = document.getElementById('pile');
  var current = null;
  var narrow = window.matchMedia('(max-width: 900px)');
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function select(item, opts) {
    opts = opts || {};
    if (current) current.querySelector('.slab').setAttribute('aria-pressed', 'false');
    current = item;
    var btn = item.querySelector('.slab');
    btn.setAttribute('aria-pressed', 'true');
    var d = item.dataset;
    els.tag.textContent = d.tag;
    els.title.textContent = d.title;
    els.sub.textContent = d.sub || '';
    els.by.textContent = d.author ? 'by ' + d.author : (d.kind === 'quit' ? 'Could not finish' : '');
    var note = item.querySelector('.slab__note');
    els.note.textContent = note ? note.textContent : '';
    els.cover.style.background = getComputedStyle(item).getPropertyValue('--bg');
    els.cover.hidden = !d.cover;
    if (d.cover) els.cover.setAttribute('src', d.cover); else els.cover.removeAttribute('src');
    els.hit.hidden = !item.classList.contains('is-hit');
    if (opts.hash !== false && history.replaceState) history.replaceState(null, '', '#' + item.id);
    if (narrow.matches) { card.classList.add('is-open'); opts.scroll = true; }
    if (opts.scroll) {
      btn.scrollIntoView({ block: narrow.matches ? 'start' : 'center', behavior: opts.smooth && !reducedMotion.matches ? 'smooth' : 'auto' });
    }
    if (opts.focus) btn.focus({ preventScroll: true });
  }

  slabs.forEach(function (btn, i) {
    btn.addEventListener('click', function () {
      select(btn.parentNode);
      if (!narrow.matches) card.scrollIntoView({ block: 'nearest' });
    });
    btn.addEventListener('keydown', function (e) {
      var j = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : -1;
      if (j >= 0 && j < slabs.length) { e.preventDefault(); slabs[j].focus(); }
    });
  });

  els.cover.addEventListener('error', function () { els.cover.hidden = true; });
  function closeCard() {
    if (!card.classList.contains('is-open')) return;
    var restoreFocus = card.contains(document.activeElement);
    card.classList.remove('is-open');
    if (current && restoreFocus) current.querySelector('.slab').focus({ preventScroll: true });
  }

  els.close.addEventListener('click', closeCard);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeCard(); });

  // Greatest hits: highlight on the pile and show the shortlist.
  var toggle = document.getElementById('hits-toggle');
  var hitlist = document.getElementById('hitlist');
  toggle.addEventListener('click', function () {
    var on = toggle.getAttribute('aria-pressed') !== 'true';
    toggle.setAttribute('aria-pressed', String(on));
    pile.classList.toggle('hits-on', on);
    hitlist.hidden = !on;
  });
  hitlist.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-jump]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    select(document.getElementById(a.getAttribute('data-jump')), { scroll: true, smooth: true, focus: true });
  });

  // In-page hash changes (back/forward, pasted links): same rules as on load.
  window.addEventListener('hashchange', function () {
    var h = location.hash.slice(1);
    if (LEGACY.has(h)) { location.replace('/list/#' + h); return; }
    var el = h && document.getElementById(h);
    if (el && el.classList.contains('slab-item')) select(el, { scroll: true, hash: false });
  });

  // Deep link: /#no-246, /#now-2, /#quit-1
  var start = h0 && document.getElementById(h0);
  if (start && start.classList.contains('slab-item')) select(start, { scroll: true, hash: false });
  else if (!narrow.matches) select(document.querySelector('#pile .slab-item'), { hash: false });
})();

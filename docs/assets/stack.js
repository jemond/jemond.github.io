/* The Stack keeps one disclosure region and moves it directly after the open spine. */
(() => {
  const legacy = new Set(['books', 'current', 'hits', 'lists', 'abandoned']);
  const drawer = document.getElementById('drawer');
  const find = name => drawer.querySelector('.drawer__' + name);
  const cover = find('cover');
  const newer = find('newer');
  const older = find('older');
  const stack = document.getElementById('stack');
  const pile = document.getElementById('pile');
  const slabs = [...stack.querySelectorAll('.slab')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current;

  function close(restoreFocus = false) {
    if (!current) return;
    current.setAttribute('aria-expanded', 'false');
    drawer.hidden = true;
    if (restoreFocus) {
      if (location.hash === '#' + current.parentElement.id) history.replaceState(null, '', location.pathname + location.search);
      current.focus();
    }
    current = null;
  }

  function reveal(btn, jump, smooth) {
    const spine = btn.getBoundingClientRect();
    const details = drawer.getBoundingClientRect();
    const top = Math.min(spine.top, details.top);
    const overflow = Math.max(spine.bottom, details.bottom) - innerHeight;
    const scroll = Math.min(top, Math.max(overflow, jump ? spine.top - innerHeight / 4 : 0));
    if (scroll) {
      window.scrollBy({ top: scroll, behavior: smooth && !reducedMotion.matches ? 'smooth' : 'instant' });
    }
  }

  function open(btn, { jump = false, smooth = false, focus = false, hash = true } = {}) {
    const item = btn.parentElement;
    if (btn !== current) {
      const top = btn.getBoundingClientRect().top;
      close();
      current = btn;
      btn.setAttribute('aria-expanded', 'true');
      const { tag, title, sub, author, kind, cover: src } = item.dataset;
      find('tag').textContent = tag;
      find('title').textContent = title;
      find('sub').textContent = sub;
      find('by').textContent = author ? 'by ' + author : (kind === 'quit' ? 'Could not finish' : '');
      find('note').textContent = item.querySelector('.slab__note')?.textContent ?? '';
      find('hit').hidden = !item.classList.contains('is-hit');
      newer.disabled = !item.previousElementSibling;
      older.disabled = !item.nextElementSibling;
      if (src !== (cover.getAttribute('src') ?? '')) {
        cover.hidden = !src;
        cover.style.visibility = 'hidden';
        if (src) cover.src = src;
        else cover.removeAttribute('src');
      }
      btn.after(drawer);
      drawer.hidden = false;
      // Compensate when closing a drawer above the new spine changes its position.
      const correction = btn.getBoundingClientRect().top - top;
      if (!jump && correction) window.scrollBy(0, correction);
    }
    if (hash) history.replaceState(null, '', '#' + item.id);
    if (focus) btn.focus({ preventScroll: true });
    const motion = drawer.getAnimations()[0];
    const scroll = () => { if (current === btn) reveal(btn, jump, smooth); };
    if (motion) motion.finished.then(scroll, () => {});
    else scroll();
  }
  cover.addEventListener('load', () => {
    cover.hidden = cover.naturalWidth <= 1;
    cover.style.visibility = '';
  });
  cover.addEventListener('error', () => { cover.hidden = true; });
  slabs.forEach((btn, i) => {
    btn.addEventListener('click', () => current === btn ? close(true) : open(btn));
    btn.addEventListener('keydown', event => {
      const next = event.key === 'ArrowDown' ? slabs[i + 1] : event.key === 'ArrowUp' ? slabs[i - 1] : null;
      if (next) { event.preventDefault(); next.focus(); }
    });
  });
  find('close').addEventListener('click', () => close(true));
  stack.addEventListener('keydown', event => { if (event.key === 'Escape') close(true); });
  newer.addEventListener('click', () => open(current.parentElement.previousElementSibling.firstElementChild, { focus: true }));
  older.addEventListener('click', () => open(current.parentElement.nextElementSibling.firstElementChild, { focus: true }));
  const toggle = document.getElementById('hits-toggle');
  const hitlist = document.getElementById('hitlist');
  toggle.addEventListener('click', () => {
    const on = toggle.getAttribute('aria-pressed') !== 'true';
    toggle.setAttribute('aria-pressed', String(on));
    pile.classList.toggle('hits-on', on);
    hitlist.hidden = !on;
  });
  hitlist.addEventListener('click', event => {
    const link = event.target.closest('a[data-jump]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    open(document.getElementById(link.dataset.jump).firstElementChild, { jump: true, smooth: true, focus: true });
  });
  function syncHash(initial = false) {
    const hash = location.hash.slice(1);
    if (legacy.has(hash)) return location.replace('/list/#' + hash);
    const item = document.getElementById(hash);
    if (item?.classList.contains('slab-item')) open(item.firstElementChild, { jump: true, hash: false });
    else if (!hash && initial && matchMedia('(min-width: 901px)').matches) open(pile.querySelector('.slab'), { hash: false });
    else if (!hash) close();
  }
  window.addEventListener('hashchange', () => syncHash());
  syncHash(true);
})();

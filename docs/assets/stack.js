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
  const hits = slabs.filter(btn => btn.parentElement.classList.contains('is-hit'));
  let current, transition;

  function adjacent(btn, direction, samePile = false) {
    const visible = slabs.filter(s => (!samePile || s.parentElement.parentElement === btn.parentElement.parentElement) && s.getClientRects().length);
    return visible[visible.indexOf(btn) + direction];
  }
  function updateNav() {
    newer.disabled = !adjacent(current, -1, true);
    older.disabled = !adjacent(current, 1, true);
  }

  function close(restoreFocus = false) {
    if (!current) return;
    current.setAttribute('aria-expanded', 'false');
    drawer.hidden = true;
    document.body.style.removeProperty('padding-bottom');
    if (location.hash === '#' + current.parentElement.id) history.replaceState(null, '', location.pathname + location.search);
    if (restoreFocus) current.focus();
    current = null;
  }

  function reveal(btn, jump) {
    const spine = btn.getBoundingClientRect();
    const details = drawer.getBoundingClientRect();
    const top = Math.min(spine.top, details.top);
    const overflow = Math.max(spine.bottom, details.bottom) - innerHeight;
    const scroll = Math.min(top, Math.max(overflow, jump ? spine.top - innerHeight / 4 : 0));
    if (scroll) window.scrollBy({ top: scroll, behavior: 'instant' });
  }

  function open(btn, { jump = false, focus = false, hash = true } = {}) {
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
      updateNav();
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
    const scroll = () => { if (current === btn && !transition) reveal(btn, jump); };
    if (motion) motion.finished.then(scroll, () => {});
    else scroll();
  }
  cover.addEventListener('load', () => {
    cover.hidden = cover.naturalWidth <= 1;
    cover.style.visibility = '';
  });
  cover.addEventListener('error', () => { cover.hidden = true; });
  slabs.forEach(btn => {
    btn.addEventListener('click', () => current === btn ? close(true) : open(btn));
    btn.addEventListener('keydown', event => {
      const next = event.key === 'ArrowDown' ? adjacent(btn, 1) : event.key === 'ArrowUp' ? adjacent(btn, -1) : null;
      if (next) { event.preventDefault(); next.focus(); }
    });
  });
  find('close').addEventListener('click', () => close(true));
  stack.addEventListener('keydown', event => { if (event.key === 'Escape') close(true); });
  newer.addEventListener('click', () => open(adjacent(current, -1, true), { focus: true }));
  older.addEventListener('click', () => open(adjacent(current, 1, true), { focus: true }));

  const link = document.getElementById('hits-toggle');
  const toggle = Object.assign(document.createElement('button'), { type: 'button', id: link.id, className: link.className });
  toggle.append(...link.childNodes);
  toggle.setAttribute('aria-controls', stack.id);
  toggle.setAttribute('aria-pressed', 'false');
  link.replaceWith(toggle);
  const status = document.getElementById('stack-status');
  const heading = stack.querySelector('.pile-heading');
  const labels = () => [heading, ...stack.querySelectorAll('.slab__mark')].filter(el => el.getClientRects().length);
  const settled = value => { document.documentElement.dataset.stackSettled = String(value); };

  function seed(btn) {
    let hash = 2166136261;
    for (const char of btn.parentElement.dataset.title) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return hash >>> 0;
  }
  function land(distance, tilt, bounce = 7) {
    return [
      { offset: 0, transform: `translateY(-${distance}px) rotate(${tilt}deg)`, easing: 'cubic-bezier(.5,0,.9,.45)' },
      { offset: .58, transform: 'translateY(0) rotate(0) scaleY(.92)', easing: 'cubic-bezier(.2,.7,.3,1)' },
      { offset: .72, transform: `translateY(-${bounce}px) rotate(${tilt * -.25}deg) scaleY(1.02)`, easing: 'ease-in' },
      { offset: .86, transform: 'translateY(0) scaleY(.98)', easing: 'ease-out' },
      { offset: 1, transform: 'none' },
    ];
  }
  function play(el, frames, timing) {
    const animation = el.animate(frames, timing);
    transition.effects.push(animation);
    return animation;
  }
  function fallAway(on) {
    const outgoing = on ? slabs.filter(btn => {
      const { top, bottom } = btn.getBoundingClientRect();
      return !hits.includes(btn) && bottom >= -innerHeight && top <= 2 * innerHeight;
    }) : hits;
    const resting = outgoing.map(btn => getComputedStyle(btn).transform);
    outgoing.forEach((btn, i) => {
      const hash = seed(btn), rest = resting[i];
      const tilt = on ? (hash % 801 - 400) / 100 : 0;
      play(btn, [{ transform: rest, opacity: 1 }, {
        transform: `translateY(${on ? 28 : 36}px) rotate(${tilt}deg) ${rest === 'none' ? '' : rest}`, opacity: 0,
      }], { delay: on ? (hash >>> 12) % 121 : i * 25, duration: on ? 220 : 200, easing: 'ease-in', fill: 'forwards' });
    });
    // The heading's end delay sets the switch at 300/260ms, independent of the stagger.
    return Promise.all(labels().map(el => play(el, { opacity: [1, 0] }, { duration: 200, endDelay: on ? 100 : 60, fill: 'forwards' }).finished));
  }
  // Uneven landing rhythm: a few slow first books, a rush in the middle, a trickle at the end,
  // with seeded jitter, the odd pair landing together and the odd pause. Scaled to `total` ms.
  function cadence(books, total) {
    if (books.length < 2) return books.map(() => 0);
    const gaps = books.slice(1).map((btn, i) => {
      const hash = seed(btn), u = (i + .5) / (books.length - 1);
      let gap = (1.7 - 1.3 * Math.sin(Math.PI * u)) * (.65 + (hash >>> 4) % 71 / 100);
      if (hash % 7 === 0) gap *= .2;
      else if (hash % 11 === 0) gap *= 2.2;
      return gap;
    });
    const sum = gaps.reduce((a, b) => a + b, 0);
    let t = 0;
    return [0, ...gaps.map(gap => Math.round(t += gap * total / sum))];
  }
  // Higher books fall for longer (time grows with the square root of the drop); thin books bounce more.
  function fall(btn, distance) {
    const hash = seed(btn), thick = parseFloat(getComputedStyle(btn.parentElement).getPropertyValue('--t')) || 15;
    return {
      duration: Math.round(Math.min(660, 380 + Math.sqrt(distance) * 9) * (.94 + (hash >>> 20) % 13 / 100)),
      bounce: Math.max(3, 10 - thick / 3.5),
    };
  }
  function dropIn(on, load = false) {
    const layout = on ? hits : slabs;
    const boxes = new Map(layout.map(btn => [btn, btn.getBoundingClientRect()]));
    const books = [...boxes.keys()].filter(btn => on || (boxes.get(btn).top < innerHeight && boxes.get(btn).bottom > 0));
    books.sort((a, b) => {
      if (on && (a === current || b === current)) return Number(a === current) - Number(b === current);
      return Number(a.closest('.quit') !== null) - Number(b.closest('.quit') !== null) || boxes.get(b).top - boxes.get(a).top;
    });
    const delays = cadence(books, on ? 600 : load ? Math.min(620, books.length * 28) : Math.min(700, books.length * 22));
    const falls = books.map(btn => fall(btn, Math.max(160, boxes.get(btn).top + 140)));
    const end = Math.max(...books.map((btn, i) => delays[i] + falls[i].duration), 0);
    if (on) labels().forEach(el => play(el, { opacity: [0, 1] }, { delay: end, duration: 160, fill: 'backwards' }));
    else if (load) {
      const impact = books.length ? delays[0] + .58 * falls[0].duration : 0;
      [document.getElementById('now-label'), heading].forEach(el =>
        play(el, { opacity: [0, 1] }, { delay: impact, duration: 200, fill: 'backwards' }));
      labels().filter(el => el !== heading).forEach(el =>
        play(el, { opacity: [0, 1] }, { delay: end, duration: 200, fill: 'backwards' }));
    }
    const landed = new Set();
    books.forEach((btn, i) => {
      const hash = seed(btn), delay = delays[i], { duration, bounce } = falls[i];
      const tilt = (.6 + (hash >>> 8) % 181 / 100) * (hash & 1 ? 1 : -1);
      const frames = land(Math.max(160, boxes.get(btn).top + 140), tilt, bounce);
      const timing = { delay, duration, composite: 'add', fill: 'backwards' };
      if (btn.parentElement.dataset.kind === 'quit') {
        // Apply gravity in viewport coordinates while preserving the resting lean.
        const lean = getComputedStyle(btn).transform;
        frames.forEach(frame => { frame.transform = frame.transform === 'none' ? lean : frame.transform + ' ' + lean; });
        play(btn, frames, { ...timing, composite: 'replace' });
        return;
      }
      play(btn, frames, timing);
      if (on && btn === current) play(drawer, frames, timing);
      // Physical neighbours stay in pile order even when an expanded hit lands last.
      const below = layout.indexOf(btn) + 1;
      for (const neighbour of layout.slice(below, below + 3)) {
        if (landed.has(neighbour) && neighbour.closest('ol') === btn.closest('ol'))
          play(neighbour, { transform: ['none', 'translateY(1px) scaleY(.985)', 'none'] },
          { delay: delay + .58 * duration, duration: 90, composite: 'add' });
      }
      landed.add(btn);
    });
  }
  function applyView(on) {
    if (on && current && !hits.includes(current)) close();
    document.body.style.removeProperty('padding-bottom');
    if (on) stack.dataset.view = 'hits';
    else delete stack.dataset.view;
    const url = new URL(location.href);
    if (on) url.searchParams.set('view', 'hits');
    else url.searchParams.delete('view');
    history.replaceState(null, '', url);
    toggle.setAttribute('aria-pressed', String(on));
    status.textContent = on ? `Showing ${hits.length} greatest hits` : `Showing all ${pile.children.length} books`;
    if (current) {
      drawer.getAnimations().forEach(animation => animation.finish());
      updateNav();
    }
    const edge = document.querySelector(on ? '.foot' : '#now-label').getBoundingClientRect().top;
    window.scrollBy({ top: edge - (on ? innerHeight - 72 : 24), behavior: 'instant' });
  }
  function finishEffects(run) {
    // Resolve pending phase promises, then release fills before measuring the next layout.
    for (const effect of run.effects) { effect.finish(); effect.cancel(); }
    run.effects.length = 0;
  }
  function complete(run) {
    finishEffects(run);
    document.documentElement.classList.remove('pre-drop');
    if (run.on !== (stack.dataset.view === 'hits')) applyView(run.on);
    if (!run.on && current) {
      const top = current.getBoundingClientRect().top - innerHeight / 4;
      // An oldest hit can need extra scroll room below the footer while its drawer is open.
      const room = Math.ceil(scrollY + top + innerHeight - document.documentElement.scrollHeight);
      if (room > 0) document.body.style.paddingBottom = room + 'px';
      window.scrollBy({ top, behavior: 'instant' });
    }
    transition = null;
    settled(true);
  }
  // A load uses the same viewport rain and cleanup as returning from Greatest hits.
  async function loadDrop(on) {
    const root = document.documentElement;
    if (!root.classList.contains('pre-drop')) {
      if (on) applyView(true);
      return;
    }
    const run = transition = { on, effects: [], load: true, scroll: scrollY };
    settled(false);
    await Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 300))]);
    await new Promise(requestAnimationFrame);
    if (run !== transition) return;
    if (scrollY > 0 || location.hash || reducedMotion.matches) return complete(run);
    if (on) applyView(true);
    run.scroll = scrollY;
    root.classList.remove('pre-drop');
    dropIn(on, true);
    await Promise.all(run.effects.map(effect => effect.finished));
    if (run === transition) complete(run);
  }
  function interruptLoad(event) {
    if (!transition?.load || (event.type === 'scroll' && scrollY === transition.scroll)) return;
    // Keep the click on its book when finishing the fall moves it before pointerup.
    if (event.type === 'pointerdown' && event.isTrusted)
      event.target.closest('.slab')?.setPointerCapture(event.pointerId);
    complete(transition);
  }
  for (const type of ['scroll', 'pointerdown', 'keydown'])
    window.addEventListener(type, interruptLoad, { capture: true, passive: true });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      if (transition?.load) complete(transition);
      document.documentElement.classList.remove('pre-drop');
    }
  });
  async function changeView(on) {
    if (transition) complete(transition);
    const run = transition = { on, effects: [] };
    const reduced = reducedMotion.matches;
    settled(false);
    toggle.setAttribute('aria-pressed', String(on));
    if (on && current && !hits.includes(current)) close();
    window.gtag?.('event', 'greatest_hits', { state: on ? 'on' : 'off' });
    await (reduced ? play(stack, { opacity: [1, 0] }, { duration: 75, fill: 'forwards' }).finished : fallAway(on));
    if (run !== transition) return;
    finishEffects(run);
    applyView(on);
    if (reduced) play(stack, { opacity: [0, 1] }, { duration: 75 });
    else dropIn(on);
    await Promise.all(run.effects.map(effect => effect.finished));
    if (run === transition) complete(run);
  }
  toggle.addEventListener('click', async () => { await changeView(toggle.getAttribute('aria-pressed') !== 'true'); });
  document.getElementById('show-all').addEventListener('click', async () => {
    toggle.focus({ preventScroll: true });
    await changeView(false);
  });
  function syncHash() {
    const hash = location.hash.slice(1);
    if (legacy.has(hash)) return location.replace('/list/#' + hash);
    const item = document.getElementById(hash);
    const book = item?.classList.contains('slab-item') && item.firstElementChild;
    const wantsHits = new URLSearchParams(location.search).get('view') === 'hits';
    if ((wantsHits || transition?.on) && book && !hits.includes(book)) {
      if (transition) complete(transition);
      applyView(false);
    }
    if (book) open(book, { jump: true, hash: false });
    else if (!hash) close();
  }
  settled(true);
  window.addEventListener('hashchange', () => syncHash());
  syncHash();
  loadDrop(new URLSearchParams(location.search).get('view') === 'hits');
})();

// Default visitor display. Catalog IDs name originals, never seasonal frames or sizes.
(() => {
  if (new URLSearchParams(location.search).get('variant') === 'singlehero') return;
  // Main pane favors house exteriors; hot-tub photo 6 is the owner-requested exception.
  const EXTERIORS = [1, 3, 28, 39, 41, 64, 6, 9, 11, 26];
  const SMALL = [1, 4, 3, 17, 28, 50, 39, 51, 41, 52, 64, 53, 6, 8, 9, 10, 11, 16, 25, 26, 27, 29, 32, 33, 43, 65, 66, 67];
  function nextPhoto(current, pane) {
    const pool = pane === 0 ? EXTERIORS : SMALL;
    const start = pool.indexOf(current[pane]);
    for (let step = 1; step <= pool.length; step++) {
      const id = pool[(start + step) % pool.length];
      if (!current.includes(id)) return id;
    }
  }

  function movement(step, width, height) {
    const vertical = height / 2, horizontal = width * 2 / 3;
    const pane = step % 3 === 2 ? 0 : 1;
    // Four vertical and two horizontal moves average one second each.
    const speed = (4 * vertical + 2 * horizontal) / 6 / 1000;
    return {pane, x: pane ? 0 : (step === 2 ? -horizontal : horizontal),
      y: pane ? vertical : 0, duration: (pane ? vertical : horizontal) / speed};
  }

  const hero = document.querySelector('.hero-photo');
  const toggle = document.querySelector('#hero-motion');
  if (!hero || !toggle) return;
  const masthead = document.querySelector('.masthead');
  const summary = document.querySelector('.listing-summary');
  const motionAction = toggle.querySelector('.motion-action');
  const heroLink = hero.querySelector('a');
  if (heroLink) heroLink.inert = true;
  document.body.classList.add('visitor-requested');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const print = matchMedia('print');
  const narrow = matchMedia('(max-width: 800px)');
  const connection = navigator.connection;
  const panes = document.createElement('div');
  panes.className = 'visitor-panes';
  let current = [1, 4, 39], step = 0;
  let ready = false, paused = false, busy = false, away = false, printing = false;
  let timer, generation = 0, seasonalHeld = false;
  let lastSeasonalState = '';
  const pending = new Set();
  const still = () => reduced.matches || connection?.saveData || !Element.prototype.animate;
  const available = () => {
    const box = hero.getBoundingClientRect();
    return !away && !printing && !print.matches && !document.hidden
      && !document.querySelector('dialog[open]') && box.bottom > (masthead?.offsetHeight || 0) && box.top < innerHeight;
  };
  function controls(refreshPanes = false) {
    if (window.seasonalClock) {
      const active = !away && !printing && !still();
      const stateKey = `${paused}:${active}:${ready}`;
      if (refreshPanes) {
        lastSeasonalState = stateKey;
        window.seasonalClock.refresh();
      } else if (stateKey !== lastSeasonalState) {
        lastSeasonalState = stateKey;
        if (typeof window.seasonalClock.sync === 'function') window.seasonalClock.sync();
        else window.seasonalClock.refresh();
      }
      return;
    }
    const text = paused ? 'Resume' : 'Pause';
    if (motionAction && motionAction.textContent !== text) motionAction.textContent = text;
    toggle.setAttribute('aria-description', 'Exterior and porch photographs. Two downward photo changes, then a sideways main-photo change.');
    toggle.hidden = Boolean(still() || print.matches || printing || document.querySelector('dialog[open]'));
  }
  function cancel() {
    clearTimeout(timer);
    timer = null;
    generation++;
    for (const abort of pending) abort();
    busy = false;
  }
  function applyChrome(height) {
    const chrome = `${height}px`;
    if (panes.dataset.slide && hero.style.getPropertyValue('--visitor-chrome') !== chrome) cancel();
    hero.style.setProperty('--visitor-chrome', chrome);
  }
  function size() {
    const height = (masthead?.getBoundingClientRect().height || 0)
      + (summary?.getBoundingClientRect().height || 0);
    applyChrome(height);
  }
  function load(id) {
    // Clone authored metadata, not provenance; generator changes flow through the catalog.
    const source = document.querySelector(`#all-photos #photo-${id}`);
    if (!source) return Promise.reject(new Error('Photo absent from current catalog'));
    const figure = source.cloneNode(true), link = figure.querySelector('a');
    const oldImage = link.querySelector('img'), image = new Image();
    figure.removeAttribute('id');
    figure.querySelector('.photo-number')?.remove();
    const url = narrow.matches ? oldImage.getAttribute('src') : link.getAttribute('href');
    const frame = document.createElement('div');
    frame.className = 'visitor-image';
    link.replaceWith(frame);
    image.alt = oldImage.alt;
    image.width = oldImage.width;
    image.height = oldImage.height;
    image.decoding = 'async';
    frame.append(image);
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = ok => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        pending.delete(abort);
        if (ok) resolve(figure);
        else { image.removeAttribute('src'); reject(new Error('Photo unavailable')); }
      };
      const abort = () => finish(false);
      const timeout = setTimeout(abort, 10000);
      pending.add(abort);
      image.src = url;
      image.decode().then(() => finish(true), abort);
    });
  }
  function slide(figure) {
    const box = panes.getBoundingClientRect();
    const move = movement(step, box.width, box.height);
    const originals = [...panes.children];
    panes.dataset.slide = move.pane ? 'aux' : 'main';
    panes.append(figure);
    const moving = move.pane ? [...originals.slice(1), figure] : [...originals, figure];
    const animations = moving.map(node => node.animate(
      {transform: ['translate(0px, 0px)', `translate(${move.x}px, ${move.y}px)`]},
      {duration: move.duration, easing: 'linear', fill: 'both'}));
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = ok => {
        if (settled) return;
        settled = true;
        pending.delete(abort);
        if (ok) {
          if (move.pane) {
            originals[2].remove();
            panes.insertBefore(figure, originals[1]);
            current = [current[0], Number(figure.dataset.position), current[1]];
          } else {
            originals[0].replaceWith(figure);
            current[0] = Number(figure.dataset.position);
            panes.classList.toggle('aux-left');
          }
          step = (step + 1) % 6;
        } else figure.remove();
        animations.forEach(animation => animation.cancel());
        delete panes.dataset.slide;
        if (ok) resolve(); else reject(new Error('Photo movement cancelled'));
      };
      const abort = () => finish(false);
      pending.add(abort);
      Promise.all(animations.map(animation => animation.finished)).then(() => finish(true), abort);
    });
  }
  async function change() {
    timer = null;
    if (!available() || paused || seasonalHeld || (ready && still()) || busy) return;
    busy = true;
    let panesChanged = false;
    const token = generation;
    const next = ready ? nextPhoto(current, step % 3 === 2 ? 0 : 1) : null;
    try {
      const figures = await Promise.all((ready ? [next] : current).map(load));
      if (token !== generation || !available() || paused || seasonalHeld) return;
      if (ready && window.seasonalClock) {
        const controller = new AbortController(), abort = () => controller.abort();
        pending.add(abort);
        panesChanged = true;
        try { await window.seasonalClock.prepare(figures[0], controller.signal); }
        finally { pending.delete(abort); }
        if (token !== generation || !available() || paused || seasonalHeld) return;
      }
      if (!ready) {
        panes.append(...figures);
        hero.append(panes);
        document.body.classList.add('visitor-mode');
        ready = true;
        panesChanged = true;
        size();
      } else {
        panesChanged = true;
        await slide(figures[0]);
      }
    } catch {
      if (token === generation) { cancel(); paused = true; }
    } finally {
      if (token === generation) busy = false;
      sync(panesChanged);
    }
  }
  function schedule() {
    if (!available() || paused || seasonalHeld || (ready && still())) { cancel(); return; }
    if (busy || timer) return;
    if (!ready) change();
    else timer = setTimeout(change, 8000);
  }
  function sync(refreshPanes = false) {
    schedule();
    controls(refreshPanes);
  }
  // Seasonal runtime owns the dial; this adapter shares pause/lifecycle without a second seasonal clock.
  window.visitorDisplay = {
    get paused() { return paused; },
    get ready() { return ready; },
    get active() { return !away && !printing && !still(); },
    resume() {
      if (!paused) return;
      paused = false;
      schedule();
    },
    hold(value) {
      if (seasonalHeld === value) return;
      seasonalHeld = value;
      schedule();
    },
  };
  toggle.addEventListener('click', () => {
    if (window.seasonalClock) return;
    paused = !paused; sync();
  });
  hero.addEventListener('focusin', () => { paused = true; sync(); });
  document.addEventListener('visibilitychange', () => sync());
  new MutationObserver(() => sync()).observe(document.body, {subtree: true, attributes: true, attributeFilter: ['open']});
  if (window.listingRuntime?.onChromeResize) {
    applyChrome(window.listingRuntime.getChromeHeight());
    window.listingRuntime.onChromeResize(height => { applyChrome(height); sync(); });
  } else {
    const observer = new ResizeObserver(() => { size(); sync(); });
    if (masthead) observer.observe(masthead);
    if (summary) observer.observe(summary);
  }
  let scrollPending = false;
  addEventListener('scroll', () => {
    if (!scrollPending) {
      scrollPending = true;
      requestAnimationFrame(() => { scrollPending = false; sync(); });
    }
  }, {passive: true});
  addEventListener('resize', () => { cancel(); size(); sync(); });
  addEventListener('pagehide', () => { away = true; sync(); });
  addEventListener('pageshow', () => { away = false; sync(); });
  addEventListener('beforeprint', () => { printing = true; sync(); });
  addEventListener('afterprint', () => { printing = false; sync(); });
  reduced.addEventListener('change', () => {
    if (!reduced.matches) paused = true;
    sync();
  });
  print.addEventListener('change', () => sync());
  connection?.addEventListener?.('change', () => sync());
  sync();
})();

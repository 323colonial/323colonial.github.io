// One shared seasonal clock for the hero and the scroll-sequenced narrative photos.
// Each original <img> stays first in its link and is never altered. Seasonal frames
// sit in a two-layer stack above it, so every fallback is "remove the stack".
(() => {
  const getVisitor = () => window.visitorDisplay;
  const manifestUrl = document.currentScript?.dataset.manifest;
  const toggle = document.querySelector('#hero-motion');
  if (!manifestUrl || !toggle || !Element.prototype.animate || navigator.connection?.saveData) return;
  const motionAction = toggle.querySelector('.motion-action');
  const dialHand = toggle.querySelector('.season-hand');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const print = matchMedia('print');
  const narrow = matchMedia('(max-width: 800px)');
  const STORE = 'colonial_seasons_paused';
  const DESCRIPTION = 'Animated seasonal concept. Opens the original property photograph.';
  const RETRIES = 2;

  let M, KN, DUR, N, S, base, HOLD, FADE;
  let incoming = null;            // detached visitor photo, outside the visible clock barrier
  let photos = [];                 // seasonal photos in page order
  let seg = 0, offset = 0;         // logical clock: timing-table segment and ms into it
  let startedAt = null;            // document.timeline time the segment began; null while frozen
  let timer = 0, carry = null, observer;
  let paused = false, stalled = false, shown = false, begun = false;
  let holdSince = null, holdTimer = 0;
  let direction = 1, lastY = scrollY, rate = 0, inflight = 0;
  try { paused = !getVisitor() && sessionStorage.getItem(STORE) === '1'; } catch { /* Storage denied: start playing. */ }

  const now = () => document.timeline.currentTime ?? performance.now();
  const dialogOpen = () => Boolean(document.querySelector('dialog[open]'));
  const still = () => reduced.matches || print.matches;
  const have = (p, keys) => keys.every(key => p.frames.get(key)?.state === 'ready');
  const participating = p => p.near && !p.figure.hidden && p.original.complete && p.original.naturalWidth > 0
    && (p.hero || Boolean(p.figure.closest('.story.is-scrolling')));

  // The dissolve a photo is in during timing segment i, and its upper-layer opacity at
  // each end. Phase is linear in time inside a segment, so sparse photos stay exact.
  function pair(p, i) {
    const keys = p.keys, at = KN[i];
    if (keys.length === 1) return {a: keys[0], b: keys[0], from: 1, to: 1};
    let n = keys.length - 1;
    while (n > 0 && keys[n] > at) n--;
    if (keys[n] > at) n = keys.length - 1; // Before its first key a photo is still in the wrap.
    const a = keys[n], b = keys[(n + 1) % keys.length], span = ((b - a + N) % N) || N;
    const from = 1 - ((at - a + N) % N) / span;
    return {a, b, from, to: Math.max(0, from - (KN[i + 1] - at) / span)};
  }
  // Frozen exactly on one of its keys, a photo needs that single frame.
  function needs(p, i, ms, running) {
    const {a, b, from} = pair(p, i);
    return a !== b && (running || ms > 0 || from < 1) ? [a, b] : [a];
  }
  function elapsed() {
    return startedAt == null ? offset : Math.min(DUR[seg], Math.max(0, now() - startedAt));
  }
  const phase = () => KN[seg] + (KN[seg + 1] - KN[seg]) * elapsed() / DUR[seg];

  // --- Frames -------------------------------------------------------------------
  // Slow links get the small tier and a smaller window; see reach().
  function small(p) {
    return M.tiers?.includes('small') && (narrow.matches || (rate > 0 && rate < 1.5) || /-small\.webp$/.test(p.original.currentSrc));
  }
  function source(p, key) {
    if (p.own.has(key)) {
      // Keys served by the untouched original reuse its own derivatives.
      const set = (p.original.getAttribute('srcset') || p.original.getAttribute('src')).split(',').map(c => c.trim().split(/\s+/)[0]);
      return new URL(small(p) ? set[0] : set.at(-1), document.baseURI).href;
    }
    const name = String(Math.floor(key)).padStart(2, '0') + (key % 1 ? 'h' : '');
    return `${base}${String(p.position).padStart(2, '0')}/${name}${small(p) ? '-small' : ''}.webp`;
  }
  function measure(url) {
    const t = performance.getEntriesByName(url).pop();
    // Cache hits report no transfer, and revalidated ones only their headers; neither
    // says anything about the link. Small bodies arrive in one burst and measure
    // latency, not throughput.
    if (!t || t.transferSize < t.encodedBodySize || t.encodedBodySize < 10000) return;
    const sample = t.encodedBodySize * 8 / Math.max(1, t.responseEnd - t.responseStart) / 1000; // Mbps
    rate = rate ? rate * .7 + sample * .3 : sample;
  }
  // How far the fetch window blooms past what the barrier needs: 0 stops prefetching.
  const reach = () => !rate ? 1 : rate < .5 ? 0 : rate < 4 ? 1 : 2;
  // Scroll outruns the clock: an open window looks one photo further than it looks in time.
  const ahead = () => reach() && reach() + 1;
  const limit = () => rate && rate < 1.5 ? 2 : rate >= 4 ? 4 : 3;

  function fail(f) {
    const wait = HOLD * (f.tries ? .3 : .1);
    f.state = 'error'; f.img = null; f.tries++;
    f.retryAt = performance.now() + wait;
    setTimeout(sync, wait + 10);
  }
  function decode(f, img) {
    f.state = 'decoding';
    img.decode().then(() => true, () => false).then(ok => {
      if (f.img !== img) return; // Abandoned: a late arrival must not attach.
      if (ok) { f.tries = 0; f.state = f.keep ? 'ready' : 'cached'; } else fail(f);
      sync();
    });
  }
  // A request nobody waits for any longer gives its slot back.
  function abandon(f) {
    inflight--;
    f.img.onload = f.img.onerror = null;
    f.img.src = '';
    f.img = null; f.state = 'idle';
  }
  // One request per frame. A prefetched frame is held undecoded and decoded in place
  // when a photo's three-frame window reaches it; it is never fetched a second time.
  function load(p, f, keep) {
    f.keep = keep;
    if (f.state === 'ready' || f.state === 'loading' || f.state === 'decoding') return;
    if (f.state === 'cached') { if (keep) decode(f, f.img); return; }
    if (f.state === 'error' && (f.tries > RETRIES || performance.now() < f.retryAt)) return;
    if (inflight >= limit()) {
      // Detached replacements must not starve the visible year or its lookahead.
      const yielding = p !== incoming?.photo && [...(incoming?.photo.frames.values() || [])].find(f => f.state === 'loading');
      if (!yielding) return;
      abandon(yielding);
    }
    const img = new Image(), url = source(p, f.key);
    img.alt = '';
    img.decoding = 'async';
    f.state = 'loading'; f.img = img;
    inflight++;
    const done = ok => {
      if (f.img !== img) return;
      inflight--;
      measure(url);
      if (!ok) fail(f);
      else if (f.keep) { decode(f, img); return; }
      else f.state = 'cached';
      sync();
    };
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = url;
  }

  // All visible current pairs go first. Then priority blooms outward on two axes:
  // next boundary, nearest photo in the scroll direction, following segment, then
  // photos further away. Never a whole year for its own sake.
  function schedule() {
    const visitor = getVisitor();
    // Nothing new is requested while the tab is hidden, printing or under a dialog.
    if (document.hidden || dialogOpen() || still() || (visitor && !visitor.active)) return;
    const live = photos.filter(participating), wanted = new Map(), order = [];
    const frozen = paused || stalled || visitor?.paused;
    const want = (p, keys, keep) => keys.forEach(key => {
      let f = p.frames.get(key);
      if (!f) p.frames.set(key, f = {key, state: 'idle', img: null, tries: 0});
      if (!wanted.has(f)) order.push([p, f]);
      wanted.set(f, wanted.get(f) || keep);
    });
    const at = (p, s) => frozen ? needs(p, seg, offset, false)
      : s === 0 ? [...needs(p, (seg + 1) % S, 0, true), ...needs(p, seg, offset, true)]
      : needs(p, (seg + 1 + s) % S, 0, true);
    if (live.length) {
      live.forEach(p => want(p, needs(p, seg, offset, !frozen), true));
      const index = live.map(p => photos.indexOf(p));
      const edge = direction > 0 ? Math.max(...index) : Math.min(...index);
      const eligible = p => p && (p.hero || p.figure.closest('.story.is-scrolling'));
      const far = frozen ? 0 : reach(), wide = ahead();
      for (let ring = 0; ring <= Math.max(far, wide); ring++) {
        for (let s = 0; s <= Math.min(ring, far); s++) for (let d = 0; d <= Math.min(ring, wide); d++) {
          if (Math.max(s, d) !== ring) continue;
          const targets = d === 0 ? live : [photos[edge + direction * d]].filter(eligible);
          // Decoded frames stay bounded: the current pair plus the next key, per photo.
          targets.forEach(p => want(p, at(p, s), s === 0 && d <= 1));
        }
      }
    }
    // Prepare detached incoming visitor panes even when all current panes are non-seasonal.
    if (incoming && !frozen) want(incoming.photo, needs(incoming.photo, seg, elapsed(), true), true);
    for (const p of [...photos, ...(incoming ? [incoming.photo] : [])]) for (const f of p.frames.values()) {
      if (wanted.get(f) || f.img?.isConnected) continue;
      // Still in the fetch window but outside the decoded one: the browser may drop its bitmap.
      if (wanted.has(f)) { if (f.state === 'ready') f.state = 'cached'; continue; }
      if (f.state === 'loading') abandon(f);
      else if (f.state !== 'error') { f.img = null; f.state = 'idle'; }
    }
    order.forEach(([p, f]) => load(p, f, wanted.get(f)));
  }

  // --- Rendering ----------------------------------------------------------------
  // Lower layer is the next key at full opacity; the upper is the current key fading
  // out. Source-over on an opaque layer is the exact linear dissolve, with full coverage.
  function paint(p) {
    const {a, b, from, to} = pair(p, seg);
    const upper = p.frames.get(a).img, next = p.frames.get(b);
    const lower = a !== b && next?.state === 'ready' ? next.img : null;
    // A new frame only ever enters beneath an opaque one, so a late paint cannot blank.
    // The spent upper layer goes first so the frame on screen is never moved.
    [...p.stack.children].forEach(layer => { if (layer !== lower && layer !== upper) layer.remove(); });
    if (lower && lower.parentNode !== p.stack) p.stack.prepend(lower);
    if (p.stack.lastElementChild !== upper) p.stack.append(upper);
    // A frame keeps its last fade while detached; it must re-enter opaque.
    for (const layer of p.stack.children) {
      layer.getAnimations().forEach(animation => animation.cancel());
      layer.style.removeProperty('opacity');
    }
    if (a === b) return;
    if (startedAt == null) { upper.style.opacity = from + (to - from) * offset / DUR[seg]; return; }
    // Sync comes from every photo sharing this one start time, not from correcting drift.
    upper.animate({opacity: [from, to]}, {duration: DUR[seg], fill: 'both'}).startTime = startedAt;
  }
  function seen(p) {
    const box = p.link.getBoundingClientRect();
    return box.bottom > 0 && box.top < innerHeight && parseFloat(p.figure.style.getPropertyValue('--photo-opacity') || 1) > .05;
  }
  function show(p) {
    const visitor = getVisitor();
    if (!p.stack) {
      p.stack = document.createElement('span');
      p.stack.className = 'season-stack';
      p.link.append(p.stack);
      p.link.setAttribute('aria-description', visitor && p.hero ? 'Animated seasonal concept.' : DESCRIPTION);
      // Photos already on screen fade in above their original; others join unseen.
      if (seen(p)) p.stack.animate({opacity: [0, 1]}, FADE);
      shown = true;
    }
    paint(p);
  }
  function leave(p) {
    p.stack?.remove();
    p.stack = null;
  }

  // --- Clock --------------------------------------------------------------------
  function freeze() {
    if (startedAt == null) return;
    offset = elapsed();
    startedAt = null;
    clearTimeout(timer);
    photos.forEach(p => { if (p.stack) paint(p); });
  }
  function boundary() {
    if (startedAt == null) return;
    const end = startedAt + DUR[seg], late = now() - end;
    if (late < 0) { timer = setTimeout(boundary, 1 - late); return; }
    seg = (seg + 1) % S; offset = 0; startedAt = null;
    // An on-time boundary continues from the ideal instant, so the year does not stretch.
    carry = late < 100 ? end : null;
    sync();
  }
  function hold(on) {
    if (!on) { holdSince = null; clearTimeout(holdTimer); return; }
    if (holdSince != null) return;
    holdSince = performance.now();
    holdTimer = setTimeout(giveUp, HOLD);
  }
  function giveUp() {
    hold(false);
    stalled = true;
    sync();
  }
  const failed = (p, keys) => keys.some(key => { const f = p.frames.get(key); return f?.state === 'error' && f.tries > RETRIES; });

  function sync() {
    if (!M) return;
    if (reduced.matches) {
      freeze();
      hold(false);
      if (incoming) incoming.finish(false);
      photos.forEach(p => {
        leave(p);
        for (const f of p.frames.values()) {
          if (f.state === 'loading') abandon(f);
        }
      });
      controls();
      return;
    }
    const visitor = getVisitor();
    const live = photos.filter(participating);
    photos.forEach(p => { if (p.stack && !live.includes(p)) leave(p); });
    // The stuck photo scrolling away, or its frame arriving, lifts a stall.
    if (stalled && live.every(p => have(p, needs(p, seg, offset, true)))) stalled = false;
    const canRun = !paused && !stalled && !visitor?.paused && (!visitor || visitor.active) && !document.hidden && !print.matches && !dialogOpen();
    const want = canRun && live.length > 0;
    const blocked = live.filter(p => !have(p, needs(p, seg, offset, true)));
    if (want && startedAt != null) {
      // Running: a late arrival joins the dissolve in progress at the shared start time.
      live.forEach(p => { if (!p.stack && !blocked.includes(p)) show(p); });
    } else if (want && !blocked.length) {
      hold(false);
      startedAt = (offset === 0 && carry != null ? carry : now()) - offset;
      live.forEach(show);
      timer = setTimeout(boundary, DUR[seg] - offset);
    } else {
      freeze();
      const waiting = want ? blocked : [];
      if (waiting.some(p => failed(p, needs(p, seg, offset, true)))) { carry = null; giveUp(); return; }
      hold(waiting.length > 0);
      // Everyone holds together. A photo without the held frame shows its original.
      live.forEach(p => {
        if (have(p, needs(p, seg, offset, false))) show(p); else leave(p);
      });
    }
    carry = null;
    schedule();
    controls();
    if (incoming) {
      const req = needs(incoming.photo, seg, elapsed(), true);
      if (failed(incoming.photo, req)) {
        incoming.finish(false);
      } else if ((startedAt != null || (live.length === 0 && canRun)) && have(incoming.photo, req)) {
        const startClock = live.length === 0 && startedAt == null;
        incoming.finish(true);
        if (startClock) sync();
      }
    }
  }

  // --- Controls -----------------------------------------------------------------
  // The dial shares the photos' finite segment animation, never an independent year.
  let dial = null, dialSegment = -1;
  function controls() {
    const visitor = getVisitor();
    toggle.hidden = !(shown || stalled || visitor) || still() || dialogOpen() || Boolean(navigator.connection?.saveData);
    const text = paused || stalled || visitor?.paused ? 'Resume' : 'Pause';
    visitor?.hold(paused || stalled);
    if (motionAction && motionAction.textContent !== text) motionAction.textContent = text;
    const q = phase(), seasons = ['Summer', 'Fall', 'Winter', 'Spring'];
    const quarter = Math.floor((q % N) / (N / 4));
    const description = `${seasons[quarter]} toward ${seasons[(quarter + 1) % 4].toLowerCase()}.`
      + (stalled ? ' Seasonal photos did not load. Resume to retry.' : '');
    if (toggle.getAttribute('aria-description') !== description) {
      toggle.setAttribute('aria-description', description);
      toggle.title = description;
    }
    if (startedAt != null && !toggle.hidden && dial?.startTime === startedAt && dialSegment === seg) return;
    dialHand.getAnimations().forEach(animation => animation.cancel());
    dial = null;
    const rotation = phase => `rotate(${phase / N * 360}deg)`;
    dialHand.style.transform = rotation(q);
    if (startedAt != null && !toggle.hidden) {
      dial = dialHand.animate({transform: [rotation(KN[seg]), rotation(KN[seg + 1])]},
        {duration: DUR[seg], fill: 'both'});
      dial.startTime = startedAt;
      dialSegment = seg;
    }
  }
  function retry() {
    stalled = false;
    photos.forEach(p => p.frames.forEach(f => {
      // A request that never settles would keep its load slot through every retry.
      if (f.state === 'loading') abandon(f);
      // Decode already released its network slot; detach identity without decrementing again.
      else if (f.state === 'decoding' || f.state === 'error') { f.img = null; f.state = 'idle'; f.tries = 0; }
    }));
  }
  function remember() {
    // Only the paused preference survives a visit to the gallery; phase never does.
    try { paused ? sessionStorage.setItem(STORE, '1') : sessionStorage.removeItem(STORE); } catch { /* Preference lasts this page only. */ }
  }
  function resume() {
    const visitor = getVisitor();
    if (visitor && !M) return;
    if (stalled) retry();
    paused = false;
    if (!visitor) remember();
    visitor?.resume();
    sync();
  }
  toggle.addEventListener('click', () => {
    const visitor = getVisitor();
    if (visitor && !M) return; // Visitor fallback owns the control until the manifest arrives.
    if (stalled) {
      retry();
      paused = false;
      if (!visitor) remember();
    } else {
      paused = !(paused || visitor?.paused);
      if (!visitor) remember();
    }
    visitor?.resume();
    sync();
  });
  function photo(figure, hero = Boolean(figure.closest('.hero-photo'))) {
    const position = Number(figure.dataset.position), entry = M.photos[position];
    const link = figure.querySelector('.visitor-image, a'), original = link?.querySelector('img');
    if (!entry || !original) return;
    const own = new Set(entry.original || []);
    // Off-table keys would break the shared boundaries; all-original photos need nothing.
    if (entry.keys.some(key => !KN.includes(key)) || entry.keys.every(key => own.has(key))) return;
    return {figure, link, original, position, own, keys: entry.keys, hero,
      frames: new Map(), stack: null, near: false};
  }
  function release(p) {
    leave(p);
    observer.unobserve(p.link);
    for (const f of p.frames.values()) {
      if (f.state === 'loading') abandon(f);
      else f.img = null;
    }
  }
  function prepare(figure, signal) {
    const visitor = getVisitor();
    const p = photo(figure, true);
    if (!p || still() || !visitor?.active) return Promise.resolve();
    if (incoming) incoming.finish(false);
    return new Promise((resolve, reject) => {
      let settled = false;
      const abort = () => finish(false);
      const timeout = setTimeout(abort, HOLD);
      const finish = ok => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', abort);
        clearTimeout(timeout);
        if (incoming?.photo === p) incoming = null;
        if (ok) {
          // Paint while detached: no original-to-season entrance fade at the cut.
          show(p);
          p.near = true;
          photos.push(p);
          observer.observe(p.link);
          resolve();
        } else {
          release(p);
          reject(new Error('Seasonal photo unavailable'));
        }
      };
      incoming = {photo: p, finish};
      signal.addEventListener('abort', abort, {once: true});
      if (signal.aborted) abort(); else sync();
    });
  }
  function refreshPhotos() {
    const visitor = getVisitor();
    const figures = [...document.querySelectorAll('.hero-photo figure, .story-photos figure')]
      .filter(figure => !visitor?.ready || !figure.matches('.hero-photo > figure'));
    const figureSet = new Set(figures);
    const byFigure = new Map();
    for (const p of photos) {
      if (!figureSet.has(p.figure)) {
        release(p);
      } else {
        byFigure.set(p.figure, p);
      }
    }
    const nextPhotos = [];
    for (const figure of figures) {
      let p = byFigure.get(figure);
      if (!p) {
        p = photo(figure);
        if (!p) continue;
        observer.observe(p.link);
        if (!p.original.complete) p.original.addEventListener('load', sync, {once: true});
      }
      nextPhotos.push(p);
    }
    photos = nextPhotos;
  }
  async function begin() {
    begun = true;
    let manifest;
    try {
      const response = await fetch(manifestUrl);
      if (!response.ok) return;
      manifest = await response.json();
    } catch { return; } // No manifest: originals remain and the controls stay hidden.
    ({knots: KN, steps: N} = manifest);
    DUR = (manifest.durations || KN.slice(1).map(() => manifest.seconds_per_segment)).map(seconds => seconds * 1000);
    S = DUR.length;
    HOLD = (manifest.hold_seconds ?? 10) * 1000;
    FADE = manifest.fade_ms ?? 600;
    base = new URL('.', new URL(manifestUrl, document.baseURI)).href;
    M = manifest;
    performance.setResourceTimingBufferSize?.(600);
    observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const p = photos.find(p => p.link === entry.target);
        if (p) p.near = entry.isIntersecting;
      });
      sync();
    }, {root: document});
    refreshPhotos();
    const watch = new MutationObserver(sync);
    document.querySelectorAll('dialog').forEach(dialog => watch.observe(dialog, {attributes: true, attributeFilter: ['open']}));
    // Stories fall back to inline originals on short or reduced layouts.
    document.querySelectorAll('.story').forEach(story => watch.observe(story, {attributes: true, attributeFilter: ['class']}));
    addEventListener('scroll', () => {
      if (scrollY !== lastY) direction = scrollY > lastY ? 1 : -1;
      lastY = scrollY;
    }, {passive: true});
    document.addEventListener('visibilitychange', sync);
    addEventListener('pageshow', sync);
    addEventListener('online', () => { if (stalled) retry(); sync(); });
    print.addEventListener('change', sync);
    // Clock state for fixtures; seek freezes the year at a point.
    window.seasonalClock = {
      prepare,
      refresh() { refreshPhotos(); sync(); },
      sync,
      resume,
      state: () => ({segment: seg, elapsed: elapsed(), phase: phase(), running: startedAt != null, paused, stalled,
        holding: holdSince != null, rate, reach: reach(), ahead: ahead(), joined: photos.filter(p => p.stack).map(p => p.position),
        decoded: Object.fromEntries(photos.map(p => [p.position, [...p.frames.values()].filter(f => f.img && f.state === 'ready').length]))}),
      seek(segment, ms = 0) {
        freeze(); hold(false);
        paused = true; stalled = false; seg = segment; offset = ms;
        sync();
      },
    };
    sync();
  }

  reduced.addEventListener('change', () => {
    // Turning the preference off never restarts motion by itself.
    if (!reduced.matches) { paused = true; shown = true; }
    if (begun) sync(); else if (!still()) begin();
  });
  print.addEventListener('change', () => { if (!begun && !still()) begin(); });
  if (!still()) begin();
})();

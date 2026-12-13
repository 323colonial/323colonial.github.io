(() => {
  const isPlainPrimaryClick = event =>
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

  // Narrative scroll position marks; existing text retains the accessible position.
  function createPhotoDots(count, current = 0) {
    const dots = document.createElement('span');
    dots.className = 'photo-dots';
    dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < count; i++) {
      const dot = document.createElement('span');
      dot.classList.toggle('is-current', i === current);
      dots.append(dot);
    }
    return dots;
  }
  function photoInset(source, width, height) {
    const w = Number(source.getAttribute('width'));
    const h = Number(source.getAttribute('height'));
    if (!w || !h) return 0;
    const photoHeight = width * h / w;
    return Math.max(0, (height - photoHeight) / 2);
  }

  const masthead = document.querySelector('.masthead');
  const summary = document.querySelector('.listing-summary');
  const heroImage = document.querySelector('.hero-photo img');
  const stories = [...document.querySelectorAll('.story')];
  const previewTravel = new WeakMap();
  // Each carrier bounds the following preview's native bottom-sticky travel.
  // A spacer preserves the section's original flow position (and nested stage timing).
  const storySlots = stories.map(story => {
    const slot = document.createElement('div');
    slot.className = 'story-slot';
    story.before(slot);
    slot.append(story);
    return slot;
  });
  function storyTop(story) {
    const slot = story.parentElement;
    return slot.offsetTop + (previewTravel.get(slot) || 0);
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 800px)');
  const printMedia = matchMedia('print');
  let tracks = [];
  let pending = false;
  let focusedPhoto = null;
  let layoutWidth = innerWidth, layoutHeight = innerHeight;
  let lastHeaderHeight = 0, lastSummaryHeight = 0, scrollPaddingTop = 0;
  let readingPoint;
  let lastBlockIndex = 0;
  const chromeListeners = new Set();
  const readingBlocks = [...document.querySelectorAll(
    '.hero-photo, .story-copy, .story-photos figure, main .gallery-intro, main .gallery-grid figure, #details, .site-footer'
  )];

  function notifyChromeResize(total) {
    for (const listener of chromeListeners) listener(total);
  }

  function findFirstVisibleBlock(line) {
    const len = readingBlocks.length;
    if (!len) return null;
    if (!stories.length) {
      // Gallery blocks are strictly top-ordered; start near the cached index.
      let i = Math.min(lastBlockIndex, len - 1);
      while (i > 0) {
        const box = readingBlocks[i].getBoundingClientRect();
        if (box.height > 0 && box.bottom <= line) {
          // Step back past up to two siblings in the same multi-column row.
          i = Math.max(0, i - 2);
          break;
        }
        i--;
      }
      for (; i < len; i++) {
        const element = readingBlocks[i];
        const box = element.getBoundingClientRect();
        if (!box.height || box.bottom <= line) continue;
        lastBlockIndex = i;
        if (box.top >= innerHeight) return null;
        return {element, box};
      }
      return null;
    }
    // Desktop inline stories vertically center .story-copy beside tall photo stacks,
    // so DOM order is not strictly monotonic in box.top.
    for (const element of readingBlocks) {
      const box = element.getBoundingClientRect();
      if (!box.height || box.bottom <= line || box.top >= innerHeight) continue;
      return {element, box};
    }
    return null;
  }

  function rememberReadingPoint() {
    // Resize has already reflowed CSS by the time its event arrives. Keep the last
    // settled viewport's anchor, including through native scroll-anchor events.
    if (innerWidth !== layoutWidth || innerHeight !== layoutHeight || printMedia.matches) return;
    readingPoint = null;
    if (document.querySelector('dialog[open]') || document.activeElement !== document.body) return;
    const hash = location.hash;
    if (scrollY <= 1) { readingPoint = {edge: 'top', hash}; return; }
    if (document.documentElement.scrollHeight - innerHeight - scrollY <= 1) {
      readingPoint = {edge: 'bottom', hash}; return;
    }
    for (const track of tracks) {
      const start = storyTop(track.story) + track.offset - track.stickyTop;
      const position = (scrollY - start) / track.step;
      if (position < 0 || position >= track.photos.length) continue;
      const index = Math.min(track.photos.length - 1, Math.floor(position) + (position % 1 >= .75 ? 1 : 0));
      readingPoint = {element: track.photos[index], story: track.story, position, fraction: 0, gap: 0, hash};
      return;
    }
    const line = scrollPaddingTop;
    // Block fractions approximate rewrapped text; use Range anchors only if exact lines become required.
    const match = findFirstVisibleBlock(line);
    if (match) {
      const {element, box} = match;
      readingPoint = {element, fraction: Math.max(0, (line - box.top) / box.height), gap: Math.max(0, box.top - line), hash};
    }
  }

  function restoreReadingPoint(point) {
    if (!point || point.hash !== location.hash || printMedia.matches
      || document.querySelector('dialog[open]') || document.activeElement !== document.body) return;
    let top = 0;
    if (point.edge === 'bottom') top = document.documentElement.scrollHeight - innerHeight;
    else if (point.element) {
      const track = tracks.find(track => track.story === point.element.closest('.story'));
      if (track && (point.story || point.element.matches('figure'))) {
        top = storyTop(track.story) + track.offset - track.stickyTop
          + (point.position ?? track.photos.indexOf(point.element)) * track.step;
      } else if (track && !narrow.matches) {
        // Mobile prose becomes the desktop pinned paragraph/photo pair.
        top = storyTop(track.story) + track.offset - track.stickyTop;
      } else {
        const box = point.element.getBoundingClientRect();
        const line = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
        top = scrollY + box.top + point.fraction * box.height - line - point.gap;
      }
    }
    // One instant correction; never disable native anchoring or animate a resize.
    scrollTo({top: Math.max(0, top), behavior: 'instant'});
  }

  stories.forEach(story => {
    story.querySelector('.scroll-cue').append(createPhotoDots(story.querySelectorAll('.story-photos figure').length));
  });

  function updatePhotos() {
    pending = false;
    if (!tracks.length) {
      rememberReadingPoint();
      return;
    }
    // A modal borrows focus; keep its photo opener available for native focus restoration.
    if (!document.querySelector('dialog[open]')) {
      focusedPhoto = document.activeElement?.closest?.('.story-photos figure') || null;
    }
    // Let the visible hero finish before competing speculative image requests.
    const canPreload = !heroImage || heroImage.complete || heroImage.getBoundingClientRect().bottom <= 0;
    // Batch all geometry reads before DOM writes to prevent inter-track reflows.
    const updates = tracks.map(track => {
      const bounds = canPreload ? track.story.getBoundingClientRect() : null;
      const start = storyTop(track.story) + track.offset - track.stickyTop;
      const distance = scrollY - start;
      const position = Math.max(0, Math.min(track.photos.length - 1, distance / track.step));
      // Hold each photo for half a step, then blend directly with scroll (no timed easing).
      const focused = focusedPhoto ? track.photos.indexOf(focusedPhoto) : -1;
      const progress = focused < 0
        ? Math.floor(position) + Math.max(0, (position % 1 - .5) * 2) : focused;
      return {track, bounds, progress, index: Math.round(progress)};
    });
    for (const {track, bounds, progress, index} of updates) {
      // Holds and distant stories retain their DOM state; layout rebuilds the tracks.
      if (track.progress !== progress) {
        const prevIndex = track.index;
        track.photos.forEach((photo, i) => {
          const opacity = Math.max(0, 1 - Math.abs(i - progress));
          const hidden = opacity === 0;
          if (hidden && photo.hidden && photo.inert && track.opacities[i] === 0 && i !== prevIndex) return;
          if (photo.hidden !== hidden) photo.hidden = hidden;
          if (track.opacities[i] !== opacity) {
            photo.style.setProperty('--photo-opacity', opacity);
            track.opacities[i] = opacity;
          }
          const isInert = i !== index;
          const ariaHidden = String(isInert);
          if (photo.inert !== isInert) photo.inert = isInert;
          if (photo.getAttribute('aria-hidden') !== ariaHidden) photo.setAttribute('aria-hidden', ariaHidden);
          if (prevIndex !== index) track.dots.children[i].classList.toggle('is-current', !isInert);
        });
        const count = `${index + 1} / ${track.photos.length}`;
        // Replacing unchanged text forces layout at the next story's geometry read.
        if (track.counter.textContent !== count) track.counter.textContent = count;
        if (prevIndex !== index) {
          track.dots.style.setProperty('--photo-inset', `${track.insets[index]}px`);
          track.index = index;
        }
        track.progress = progress;
      }
      // Preload only nearby sequences, not the next frames of every distant story.
      if (canPreload && bounds.top < innerHeight * 2 && bounds.bottom > 0) {
        const end = Math.min(track.images.length, index + 3);
        for (let i = index + 1; i < end; i++) {
          if (track.images[i].loading !== 'eager') track.images[i].loading = 'eager';
        }
      }
    }
    rememberReadingPoint();
  }

  function layoutStories() {
    const point = innerWidth !== layoutWidth || innerHeight !== layoutHeight ? readingPoint : null;
    const headerHeight = masthead.getBoundingClientRect().height;
    const summaryHeight = summary?.getBoundingClientRect().height || 0;
    const prevChrome = lastHeaderHeight + lastSummaryHeight;
    lastHeaderHeight = headerHeight;
    lastSummaryHeight = summaryHeight;
    document.documentElement.style.setProperty('--header-height', `${headerHeight}px`);
    document.documentElement.style.setProperty('--summary-height', `${summaryHeight}px`);
    // Enlarged text must leave reading room, not pin controls beyond the viewport.
    document.documentElement.classList.toggle('reading-space-limited', headerHeight + summaryHeight > innerHeight - 160);
    // Batch each geometry phase across stories instead of forcing layout per story.
    storySlots.forEach(slot => {
      slot.classList.remove('has-preview');
      slot.style.removeProperty('--preview-travel');
      slot.style.removeProperty('--preview-bottom');
      previewTravel.set(slot, 0);
    });
    const sections = stories.map(story => {
      story.classList.remove('is-scrolling');
      const photos = [...story.querySelectorAll('.story-photos figure')];
      story.style.removeProperty('--frame-height');
      photos.forEach(photo => {
        photo.hidden = false;
        photo.style.removeProperty('--photo-opacity');
        photo.inert = false;
        photo.removeAttribute('aria-hidden');
      });
      const cue = story.querySelector('.scroll-cue');
      cue.hidden = true;
      return {story, photos, cue};
    });
    scrollPaddingTop = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const measured = sections.map(({story, photos, cue}, i) => {
      const style = getComputedStyle(story);
      const borderHeight = parseFloat(style.getPropertyValue('--border-lines')) * parseFloat(style.lineHeight);
      const previousColor = i > 0 && getComputedStyle(stories[i - 1]).backgroundColor;
      const stickyTop = headerHeight + summaryHeight + borderHeight + (narrow.matches ? 16 : 24);
      const available = innerHeight - stickyTop - 32;
      const copyHeight = story.querySelector('.story-copy').getBoundingClientRect().height;
      const photoWidth = story.querySelector('.story-photos').getBoundingClientRect().width;
      const photoHeight = Math.min(available - 110, photoWidth * .75);
      const padding = parseFloat(style.paddingTop);
      const offset = padding + borderHeight + (narrow.matches ? copyHeight + 28 : 0);
      const step = Math.max(240, innerHeight * .5);
      const images = photos.map(photo => photo.querySelector('img'));
      const insets = images.map(img => photoInset(img, photoWidth, photoHeight));
      return {story, photos, images, cue, previousColor, borderHeight, stickyTop, available, copyHeight, photoHeight, padding, offset, step, insets,
        opacities: photos.map(() => -1), index: -1,
        counter: cue.querySelector('.slide-count'), dots: cue.querySelector('.photo-dots')};
    });
    for (const {story, previousColor} of measured) {
      if (previousColor) story.style.setProperty('--previous-story-color', previousColor);
    }
    // Short windows and reduced motion use ordinary, fully visible photographs.
    tracks = measured.filter(({available, copyHeight}) =>
      !reducedMotion.matches && available >= 300 && (narrow.matches || copyHeight <= available));
    for (const {story, cue, photoHeight} of tracks) {
      story.style.setProperty('--photo-height', `${photoHeight}px`);
      cue.hidden = false;
      story.classList.add('is-scrolling');
    }
    // Reserve the tallest caption as well as the image, so blending never shifts the stage.
    const frameHeights = tracks.map(({photos}) => Math.max(...photos.map(photo => photo.getBoundingClientRect().height)));
    tracks.forEach(({story}, i) => story.style.setProperty('--frame-height', `${frameHeights[i]}px`));
    const heights = tracks.map(({story, offset, padding, photos, step}) => {
      const stage = story.querySelector(narrow.matches ? '.story-photos' : '.story-stage');
      // The final photo gets a full viewing step after its blend has finished.
      return offset + stage.getBoundingClientRect().height + padding + photos.length * step;
    });
    const sectionHeights = new Map(sections.map(({story}) => {
      const index = tracks.findIndex(track => track.story === story);
      return [story, index < 0 ? story.getBoundingClientRect().height : heights[index]];
    }));
    // Native sticky positioning stays synchronized with compositor scrolling, even
    // while image decoding or other main-thread work delays the photo updates.
    const previews = tracks.flatMap(({story, offset, stickyTop, photos, step}) => {
      const next = stories[stories.indexOf(story) + 1];
      if (!next) return [];
      const travel = photos.length * step;
      const previewTop = stickyTop + sectionHeights.get(story) - offset - travel;
      return [{slot: next.parentElement, travel,
        bottom: innerHeight - previewTop - sectionHeights.get(next)}];
    });
    tracks.forEach(({story}, i) => story.style.setProperty('--story-height', `${heights[i]}px`));
    previews.forEach(({slot, travel, bottom}) => {
      slot.style.setProperty('--preview-travel', `${travel}px`);
      slot.style.setProperty('--preview-bottom', `${bottom}px`);
      slot.classList.add('has-preview');
      previewTravel.set(slot, travel);
    });
    if (Math.abs(headerHeight + summaryHeight - prevChrome) > 0.01) {
      notifyChromeResize(headerHeight + summaryHeight);
    }
    restoreReadingPoint(point);
    layoutWidth = innerWidth;
    layoutHeight = innerHeight;
    window.updatePhotos();
  }

  function scrollToPhoto(storyIndex, photoPosition, {preferCopyOnMobile = false} = {}) {
    const story = stories[storyIndex];
    if (!story) return;
    const figures = [...story.querySelectorAll('.story-photos figure')];
    const photoIdx = figures.findIndex(f => Number(f.dataset.position) === photoPosition);
    if (photoIdx < 0) return;

    const img = figures[photoIdx].querySelector('img');
    if (img && img.loading !== 'eager') img.loading = 'eager';

    const track = tracks.find(t => t.story === story);
    if (track) {
      const top = storyTop(track.story);
      const targetTop = preferCopyOnMobile && narrow.matches
        ? Math.max(0, top + track.padding + track.borderHeight - (scrollPaddingTop || 24) + 8)
        : Math.max(0, top + track.offset - track.stickyTop + photoIdx * track.step + 4);
      scrollTo({top: targetTop, behavior: 'instant'});
      updatePhotos();
    } else {
      figures[photoIdx].scrollIntoView({behavior: 'instant', block: 'center'});
    }
  }

  // Navigation and input between resize and its queued layout beat an old anchor.
  ['wheel', 'touchmove', 'pointerdown', 'keydown'].forEach(type =>
    addEventListener(type, () => {
      if (innerWidth !== layoutWidth || innerHeight !== layoutHeight) readingPoint = null;
    }, {passive: true}));
  ['hashchange', 'beforeprint'].forEach(type =>
    addEventListener(type, () => { readingPoint = null; }));

  heroImage?.addEventListener('load', updatePhotos);
  heroImage?.addEventListener('error', updatePhotos);
  addEventListener('scroll', () => {
    if (!pending) { pending = true; requestAnimationFrame(updatePhotos); }
  }, {passive: true});
  document.addEventListener('focusin', event => {
    readingPoint = null;
    if (!tracks.length) return;
    updatePhotos();
    const story = event.target?.closest?.('.story');
    if (!story) return;
    const shift = story.getBoundingClientRect().top + scrollY - storyTop(story);
    if (shift >= 0) return;
    const bounds = event.target.getBoundingClientRect();
    // Native focus scrolling cannot reach an offscreen link in a pinned preview.
    if (bounds.bottom > innerHeight) {
      const borderHeight = parseFloat(getComputedStyle(story, '::before').height) || 0;
      const clearance = (scrollPaddingTop || parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + borderHeight;
      scrollTo(0, scrollY + bounds.top - shift - clearance);
      updatePhotos();
    }
  });
  if (stories.length) {
    document.addEventListener('focusout', () => requestAnimationFrame(updatePhotos));
  }
  let layoutPending = false;
  function scheduleLayout() {
    if (layoutPending) return;
    layoutPending = true;
    requestAnimationFrame(() => {
      layoutPending = false;
      layoutStories();
    });
  }
  addEventListener('resize', scheduleLayout);
  reducedMotion.addEventListener('change', layoutStories);
  const headerObserver = new ResizeObserver(entries => {
    // Width changes can notify both paths; share one layout per animation frame.
    const changed = entries.some(({target}) => {
      const prev = target === masthead ? lastHeaderHeight : lastSummaryHeight;
      return Math.abs(target.getBoundingClientRect().height - prev) > 0.01;
    });
    if (!changed) return;
    const headerHeight = masthead.getBoundingClientRect().height;
    const summaryHeight = summary?.getBoundingClientRect().height || 0;
    if (Math.abs(headerHeight + summaryHeight - (lastHeaderHeight + lastSummaryHeight)) > 0.01) {
      notifyChromeResize(headerHeight + summaryHeight);
    }
    scheduleLayout();
  });
  headerObserver.observe(masthead);
  if (summary) headerObserver.observe(summary);

  window.layoutStories = layoutStories;
  window.updatePhotos = updatePhotos;
  window.listingRuntime = {
    layoutStories,
    updatePhotos,
    scrollToPhoto,
    getChromeHeight: () => lastHeaderHeight + lastSummaryHeight,
    onChromeResize(callback) {
      chromeListeners.add(callback);
      return () => chromeListeners.delete(callback);
    },
  };

  document.fonts.ready.then(scheduleLayout);
  layoutStories();

  const detailsDialog = document.querySelector('#property-details');
  const detailsLink = document.querySelector('.price a');
  const detailGrid = document.querySelector('#details .detail-grid');
  if (detailsDialog && detailsLink && detailGrid && typeof detailsDialog.showModal === 'function') {
    detailsDialog.append(detailGrid.cloneNode(true));
    detailsLink.setAttribute('aria-haspopup', 'dialog');
    detailsLink.addEventListener('click', event => {
      if (!isPlainPrimaryClick(event)) return;
      event.preventDefault();
      detailsDialog.showModal();
    });
    detailsDialog.addEventListener('close', () => detailsLink.focus({preventScroll: true}));
    document.querySelector('#details')?.classList.add('has-dialog');
  }
})();

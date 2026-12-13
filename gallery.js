(() => {
  const links = [...document.querySelectorAll('[data-gallery-image]')];
  const viewer = document.querySelector('#photo-viewer');
  const image = document.querySelector('#viewer-image');
  const caption = document.querySelector('#viewer-caption');
  const title = document.querySelector('#viewer-title');
  const fullSize = document.querySelector('#full-size');
  const error = document.querySelector('#viewer-error');
  const previews = [];

  const isPlainPrimaryClick = event =>
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

  const photoIndexById = new Map();
  links.forEach((item, index) => {
    const id = item.closest('figure')?.id;
    if (id) photoIndexById.set(id, index);
  });

  let current = 0;
  let opener;
  let expectedHref = '';

  function showPhoto(index) {
    if (!links.length) return;
    current = (index + links.length) % links.length;
    const link = links[current];
    const thumbnail = link.querySelector('img');
    const href = link.getAttribute('href');
    expectedHref = href;
    image.alt = thumbnail.alt;
    fullSize.href = href;
    if (image.getAttribute('src') === href && image.complete && image.naturalWidth > 0) {
      error.hidden = true;
      image.style.visibility = 'visible';
    } else {
      error.textContent = 'Loading photo…';
      error.hidden = false;
      // Browsers retain the previous pixels until the new source loads.
      image.style.visibility = 'hidden';
      if (image.getAttribute('src') === href) image.removeAttribute('src');
      image.src = href;
    }
    caption.replaceChildren(...[...link.parentElement.querySelector('figcaption').children]
      .filter(child => !child.classList.contains('photo-number'))
      .map(child => child.cloneNode(true)));
    title.textContent = `Photo ${current + 1} of ${links.length}`;
    previews.forEach((preview, side) => {
      const adjacent = links[(current + (side === 0 ? -1 : 1) + links.length) % links.length];
      // Placeholder and concept images belong beside their full disclosure, never in a tiny preview.
      preview.hidden = Boolean(adjacent.parentElement.querySelector('.photo-note'));
      if (!preview.hidden) preview.src = adjacent.querySelector('img').getAttribute('src');
    });
  }

  // Keep ordinary image links working with no JS or without native dialog support.
  if (viewer && links.length && typeof viewer.showModal === 'function') {
    ['previous-photo', 'next-photo'].forEach((id, side) => {
      const preview = new Image(64, 48);
      preview.alt = '';
      preview.className = 'viewer-preview';
      preview.addEventListener('error', () => { preview.hidden = true; });
      document.getElementById(id).insertAdjacentElement(side === 0 ? 'afterbegin' : 'beforeend', preview);
      previews.push(preview);
    });
    document.addEventListener('click', event => {
      const link = event.target?.closest?.('[data-gallery-image], [data-photo]');
      if (!link || !isPlainPrimaryClick(event)) return;
      const index = link.hasAttribute('data-photo')
        ? (photoIndexById.get(`photo-${link.dataset.photo}`) ?? -1) : links.indexOf(link);
      if (index < 0) return;
      event.preventDefault();
      opener = link;
      showPhoto(index);
      viewer.showModal();
    });
    document.querySelector('#previous-photo').addEventListener('click', () => showPhoto(current - 1));
    document.querySelector('#next-photo').addEventListener('click', () => showPhoto(current + 1));
    viewer.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        showPhoto(current + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    });
    viewer.addEventListener('close', () => opener?.focus({preventScroll: true}));
    image.addEventListener('error', () => {
      if (image.getAttribute('src') !== expectedHref) return;
      error.textContent = 'Image could not load. Try opening the full-size image directly.';
      error.hidden = false;
    });
    image.addEventListener('load', () => {
      if (image.getAttribute('src') !== expectedHref) return;
      error.hidden = true;
      image.style.visibility = 'visible';
    });
  }

  const catalog = document.querySelector('#all-photos');
  if (catalog && typeof catalog.showModal === 'function') {
    let catalogOpener;
    document.querySelectorAll('[data-all-photos]').forEach(link => {
      link.addEventListener('click', event => {
        if (!isPlainPrimaryClick(event)) return;
        event.preventDefault();
        catalogOpener = link;
        catalog.showModal();
      });
    });
    catalog.addEventListener('close', () => catalogOpener?.focus({preventScroll: true}));
  }
})();

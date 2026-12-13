// Shared browser-fixture helpers (zero dependencies, directly importable over http.server).

export function createRunner(title, outputSelector = '#results') {
  const results = [];
  return {
    results,
    check(ok, name) {
      results.push(`${ok ? 'PASS' : 'FAIL'}: ${name}`);
    },
    finish(header = '') {
      const text = (header ? `${header}\n\n` : '') + results.join('\n');
      document.querySelector(outputSelector).textContent = text;
      const failed = results.some(row => row.startsWith('FAIL') || row.includes(': FAIL'));
      document.title = `${failed ? 'FAIL' : 'PASS'}: ${title}`;
    },
  };
}

export async function settle(win = window, frames = 2) {
  for (let i = 0; i < frames; i++) {
    await new Promise(resolve => win.requestAnimationFrame(resolve));
  }
}

export async function loadFrame(frame, src) {
  await new Promise(resolve => {
    frame.onload = resolve;
    frame.src = src;
  });
  return [frame.contentDocument, frame.contentWindow];
}

export async function loadSrcdoc(frame, html, { base = new URL('../', location.href), inject = '', sandbox = null } = {}) {
  if (sandbox == null) frame.removeAttribute('sandbox');
  else frame.setAttribute('sandbox', sandbox);
  await new Promise(resolve => {
    frame.onload = resolve;
    frame.srcdoc = html.replace('<head>', `<head><base href="${base}">${inject}`);
  });
  return [frame.contentDocument, frame.contentWindow];
}

export function storyGeometry(win, story) {
  const mobile = win.innerWidth <= 800;
  const style = win.getComputedStyle(story);
  const sticky = story.querySelector(mobile ? '.story-photos' : '.story-stage');
  const borderLines = parseFloat(style.getPropertyValue('--border-lines')) || 0;
  const borderHeight = borderLines * parseFloat(style.lineHeight);
  const offset = parseFloat(style.paddingTop) + borderHeight
    + (mobile ? story.querySelector('.story-copy').getBoundingClientRect().height + 28 : 0);
  const slot = story.closest('.story-slot');
  const flowTop = slot
    ? slot.getBoundingClientRect().bottom + win.scrollY - story.getBoundingClientRect().height
    : story.getBoundingClientRect().top + win.scrollY;
  const inset = parseFloat(win.getComputedStyle(sticky).top);
  const step = Math.max(240, win.innerHeight * 0.5);
  return { start: flowTop + offset - inset, step, inset, offset, sticky };
}

export function luminance(color) {
  return color.match(/[\d.]+/g).slice(0, 3).map(Number)
    .map(value => value / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
}

export function contrast(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

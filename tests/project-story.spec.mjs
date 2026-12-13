import { test, expect } from 'playwright/test';

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
];

const SHOW_TARGETS = [
  {
    id: 'firepit-path',
    label: 'See the firepit path',
  },
  {
    id: 'great-room-dusk',
    label: 'See the great room at dusk',
  },
  {
    id: 'seasonal-loop',
    label: 'Watch the seasonal loop on the house',
  },
  {
    id: 'hot-tub-winter',
    label: 'See the hot tub on a winter night',
  },
  {
    id: 'narrative-scroll',
    label: 'Try the narrative scroll',
  },
];

function attachErrorGuards(page) {
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => pageErrors.push(err.message));
  return { consoleErrors, pageErrors };
}

test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', route => new URL(route.request().url()).origin === baseURL
    ? route.continue() : route.abort());
});

test('trigger exists on / and /index.html, and is excluded from /gallery.html', async ({ page }) => {
  const { consoleErrors, pageErrors } = attachErrorGuards(page);

  for (const route of ['/', '/index.html']) {
    await page.goto(route);
    const trigger = page.locator('#story-trigger');
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(trigger).toHaveAttribute('aria-label', /Selling a Mountain Cabin Like a Software Project/);
    const box = await trigger.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }

  await page.goto('/gallery.html');
  await expect(page.locator('#story-trigger')).toHaveCount(0);
  await expect(page.locator('#project-story')).toHaveCount(0);
  await expect(page.locator('#story-restore')).toHaveCount(0);
  await expect(page.locator('script[src*="project-story"]')).toHaveCount(0);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

for (const viewport of VIEWPORTS) {
  test(`story pop-out renders verbatim prose, chart, images, and close/focus controls (${viewport.name})`, async ({ page, context }) => {
    const { consoleErrors, pageErrors } = attachErrorGuards(page);
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');
    await expect(page.locator('.visitor-panes > figure')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    if (viewport.width <= 800) {
      const mastheadHeight = await page.locator('.masthead').evaluate(el => el.getBoundingClientRect().height);
      expect(mastheadHeight).toBeLessThanOrEqual(145);
    }

    const ax = await context.newCDPSession(page);
    const closedTree = await ax.send('Accessibility.getFullAXTree');
    for (const role of ['banner', 'main', 'contentinfo']) {
      expect(closedTree.nodes.filter(n => !n.ignored && n.role?.value === role)).toHaveLength(1);
    }
    await expect(page.locator('h1')).toHaveCount(1);

    const trigger = page.locator('#story-trigger');
    await trigger.click();

    const dialog = page.locator('#project-story');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#project-story-title')).toHaveText('Selling a Mountain Cabin Like a Software Project');
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(dialog.locator('header, main, footer, [role="banner"], [role="main"], [role="contentinfo"]')).toHaveCount(0);
    await expect(page.locator('h1')).toHaveCount(1);
    const openTree = await ax.send('Accessibility.getFullAXTree');
    expect(openTree.nodes.some(n => !n.ignored && n.role?.value === 'dialog' && n.name?.value === 'Selling a Mountain Cabin Like a Software Project')).toBe(true);

    const prose = (await dialog.innerText()).replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
    expect(prose).not.toContain('[Inline graphic:');
    expect(prose).not.toContain('[Show it:');
    for (const snippet of [
      'I spent roughly 160 hours building a custom website to sell a two-bedroom mountain cabin in Berkeley Springs, West Virginia.',
      'The house sold in cash to the very first person who walked through the door on Day 0. They probably never even saw the website.',
      'Part 1: Selling the House',
      'Two completely separate markets',
      'The Day-0 effect and the decay curve',
      'The MLS moat and the traffic reality',
      'Spending ~$20,000 to tell a story',
      '$420,000',
      '$470,000',
      '$390,000',
      '$520,000',
      '$505,000',
      '$499,000',
      '$519,000',
      '$506,000',
      '40% of total traffic',
      'Sherwin-Williams Sea Salt',
      'remove anything that reminds a buyer of home maintenance.',
      'Part 2: Building the Website',
      'Why build it at all?',
      'Folding a year into a single day',
      'A 3D model just to keep the light honest',
      'The hot tub and the pixel-alignment rabbit hole',
      'Scroll choreography and what analytics actually showed',
      'What stuck with me',
      'gentler Cherenkov radiation in a reactor pool',
      "most of the leverage happens before launch: picking the exact audience you're building for, fixing the tiny details that signal care, and being completely ready on Day 0.",
    ]) {
      expect(prose).toContain(snippet);
    }
    await expect(dialog.locator('code', { hasText: 'align.py' })).toBeVisible();

    // Traffic chart verification.
    const chart = dialog.locator('.story-traffic-chart');
    await chart.scrollIntoViewIfNeeded();
    await expect(chart).toBeVisible();
    await expect(chart.locator('.story-chart-title')).toHaveText('Launch-week site traffic (Oct 6–9)');
    const svg = chart.locator('svg.story-chart-svg');
    await expect(svg).toBeVisible();
    await expect(svg).toHaveAttribute('role', 'img');
    await expect(svg).toHaveAttribute('aria-label', /October 6.*25.*October 7.*565.*630.*October 8.*160.*170.*October 9.*60.*63/);
    const svgText = await svg.textContent();
    for (const label of ['Oct 6', 'Oct 7', 'Oct 8', 'Oct 9', '~25', '~565', '~630', '~160', '~170', '~60', '~63']) {
      expect(svgText).toContain(label);
    }
    const barBoxes = await svg.locator('rect').evaluateAll(rects =>
      rects.map(r => r.getBoundingClientRect()).filter(b => b.width > 0 && b.height > 0)
    );
    expect(barBoxes.length).toBeGreaterThanOrEqual(8);

    // Every inline story image must load cleanly from existing site assets.
    const figures = dialog.locator('.story-popout-figure img');
    const imgCount = await figures.count();
    expect(imgCount).toBe(7);
    for (let i = 0; i < imgCount; i++) {
      const img = figures.nth(i);
      await img.scrollIntoViewIfNeeded();
      await expect(img).toHaveAttribute('alt', /\S+/);
      await expect.poll(() => img.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true);
      const srcPath = await img.evaluate(el => new URL(el.currentSrc || el.src).pathname);
      expect(srcPath).toMatch(/^\/assets\/(listing|seasons-next)\//);
    }

    // Close via top Close button restores focus to trigger.
    await dialog.locator('#story-popout-close').click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('#story-restore')).not.toBeVisible();
    await expect(trigger).toBeFocused();

    // Re-open, scroll down, close via bottom "Return to listing" button, verify reset on next open.
    await trigger.click();
    await expect(dialog).toBeVisible();
    const returnBtn = dialog.locator('[data-story-close]');
    await returnBtn.scrollIntoViewIfNeeded();
    expect(await dialog.locator('.story-popout-body').evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await returnBtn.click();
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();

    // Re-open starts at top; Escape closes and restores focus.
    await trigger.click();
    await expect(dialog).toBeVisible();
    expect(await dialog.locator('.story-popout-body').evaluate(el => el.scrollTop)).toBe(0);
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test(`Show it controls minimize, steer to targets, restore scroll position, and dismiss (${viewport.name})`, async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorGuards(page);
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');
    await expect(page.locator('.visitor-panes > figure')).toHaveCount(3);
    await expect.poll(() => page.evaluate(() => Boolean(window.seasonalClock))).toBe(true);

    const trigger = page.locator('#story-trigger');
    const dialog = page.locator('#project-story');
    const bodyEl = dialog.locator('.story-popout-body');
    const restoreBar = page.locator('#story-restore');
    const restoreBtn = page.locator('#story-restore-btn');

    await trigger.click();
    await expect(dialog).toBeVisible();

    for (const target of SHOW_TARGETS) {
      const btn = dialog.locator(`.story-show-it[data-show-target="${target.id}"]`);
      await expect(btn).toHaveText(target.label);
      await btn.scrollIntoViewIfNeeded();
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const savedScrollTop = await bodyEl.evaluate(el => el.scrollTop);
      expect(savedScrollTop).toBeGreaterThan(0);

      await btn.click();
      await expect(dialog).not.toBeVisible();
      await expect(restoreBar).toBeVisible();
      await expect(restoreBtn).toBeFocused();
      await expect(restoreBar).toContainText(target.label);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

      if (target.id === 'firepit-path') {
        const fig = page.locator('.story').nth(2).locator('figure[data-position="67"]');
        await expect.poll(() => fig.evaluate(el => ({
          hidden: el.hidden,
          inert: el.inert,
          opacity: el.style.getPropertyValue('--photo-opacity'),
        }))).toEqual({ hidden: false, inert: false, opacity: '1' });
        await expect.poll(() => fig.locator('a > img').evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true);
      } else if (target.id === 'seasonal-loop') {
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
        await expect.poll(() => page.evaluate(() => {
          const s = window.seasonalClock?.state();
          return Boolean(s && s.running && !s.paused);
        })).toBe(true);
      } else if (target.id === 'great-room-dusk') {
        const fig = page.locator('.story').nth(1).locator('figure[data-position="2"]');
        await expect.poll(() => fig.evaluate(el => ({
          hidden: el.hidden,
          inert: el.inert,
          opacity: el.style.getPropertyValue('--photo-opacity'),
        }))).toEqual({ hidden: false, inert: false, opacity: '1' });
        await expect.poll(() => page.evaluate(() => window.seasonalClock?.state().segment)).toBe(6);
        await expect.poll(() => fig.evaluate(el => {
          const imgs = [...el.querySelectorAll('.season-stack img')];
          return imgs.some(img => /\/02\/05(-small)?\.webp$/.test(new URL(img.src).pathname) && img.complete && img.naturalWidth > 0);
        })).toBe(true);
      } else if (target.id === 'hot-tub-winter') {
        const fig = page.locator('.story').nth(2).locator('figure[data-position="6"]');
        await expect.poll(() => fig.evaluate(el => ({
          hidden: el.hidden,
          inert: el.inert,
          opacity: el.style.getPropertyValue('--photo-opacity'),
        }))).toEqual({ hidden: false, inert: false, opacity: '1' });
        await expect.poll(() => page.evaluate(() => window.seasonalClock?.state().segment)).toBe(8);
        await expect.poll(() => fig.evaluate(el => {
          const imgs = [...el.querySelectorAll('.season-stack img')];
          return imgs.some(img => /\/06\/06(-small)?\.webp$/.test(new URL(img.src).pathname) && img.complete && img.naturalWidth > 0);
        })).toBe(true);
      } else if (target.id === 'narrative-scroll') {
        const story1 = page.locator('.story').nth(0);
        const fig = story1.locator('figure[data-position="39"]');
        await expect.poll(() => fig.evaluate(el => ({
          hidden: el.hidden,
          inert: el.inert,
          opacity: el.style.getPropertyValue('--photo-opacity'),
        }))).toEqual({ hidden: false, inert: false, opacity: '1' });
        const inView = await story1.evaluate(el => {
          const r = el.getBoundingClientRect();
          return r.top < innerHeight && r.bottom > 0;
        });
        expect(inView).toBe(true);
      }

      // Restore narrative at the exact saved scroll position.
      await restoreBtn.click();
      await expect(dialog).toBeVisible();
      await expect(restoreBar).not.toBeVisible();
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const restoredScrollTop = await bodyEl.evaluate(el => el.scrollTop);
      expect(Math.abs(restoredScrollTop - savedScrollTop)).toBeLessThanOrEqual(2);
    }

    // Minimize on a temporary seeked state, verify native dialog hides #story-restore, then dismiss.
    const duskBtn = dialog.locator('.story-show-it[data-show-target="great-room-dusk"]');
    await duskBtn.scrollIntoViewIfNeeded();
    await duskBtn.click();
    await expect(restoreBar).toBeVisible();

    await page.getByRole('link', { name: 'Property details', exact: true }).click();
    await expect(page.locator('#property-details')).toBeVisible();
    await expect(restoreBar).not.toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#property-details')).not.toBeVisible();
    await expect(restoreBar).toBeVisible();

    await page.locator('#story-restore-dismiss').click();
    await expect(restoreBar).not.toBeVisible();
    await expect(dialog).not.toBeVisible();
    await expect.poll(() => page.evaluate(() => {
      const s = window.seasonalClock?.state();
      return Boolean(s && s.running && !s.paused);
    })).toBe(true);

    // Re-opening after dismiss starts back at top.
    await trigger.click();
    await expect(dialog).toBeVisible();
    expect(await bodyEl.evaluate(el => el.scrollTop)).toBe(0);
    await page.keyboard.press('Escape');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
}

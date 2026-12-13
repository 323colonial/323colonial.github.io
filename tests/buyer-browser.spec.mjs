import { test, expect } from 'playwright/test';
import { blockExternalRequests } from './helpers/playwright.mjs';

test.beforeEach(async ({ context, baseURL }) => {
  await blockExternalRequests(context, baseURL);
});

for (const width of [1440, 390]) for (const route of ['/', '/?variant=singlehero']) {
  test(`${route} image hover preserves keyboard focus at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1040 });
    async function checkImage(link) {
      await link.hover();
      expect(await link.evaluate(element => getComputedStyle(element, '::after').content)).toBe('none');
      await page.keyboard.press('Tab');
      await link.focus();
      await expect(link).toBeFocused();
      expect(await link.evaluate(element => {
        const css = getComputedStyle(element);
        return [element.matches(':focus-visible'), css.outlineStyle, css.outlineWidth, css.outlineOffset];
      })).toEqual([true, 'solid', '3px', '4px']);
    }
    await page.goto(route);
    if (route === '/') await expect(page.locator('.visitor-panes > figure')).toHaveCount(3);
    else {
      await expect(page.locator('#seasonal-hero .season-stack')).toBeVisible();
      await checkImage(page.locator('#seasonal-hero'));
    }
    await checkImage(page.locator('.story .media-record > a').first());
    await page.locator('[data-all-photos]').click();
    await checkImage(page.locator('#all-photos [data-gallery-image]').first());
    await page.keyboard.press('Enter');
    await expect(page.locator('#photo-viewer')).toBeVisible();
    await page.locator('#viewer-image').hover();
    await expect(page.locator('#viewer-image')).toHaveCSS('border-top-width', '0px');
    await page.keyboard.press('Escape');
    await expect(page.locator('#all-photos [data-gallery-image]').first()).toBeFocused();
    await page.goto('/gallery.html');
    await checkImage(page.locator('[data-gallery-image]').first());
    await page.keyboard.press('Enter');
    await expect(page.locator('#photo-viewer')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-gallery-image]').first()).toBeFocused();
  });
}

for (const width of [1440, 390]) {
  test(`following narrative pane stays fixed before scroll handlers run at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1040 });
    await page.goto('/');
    await expect(page.locator('.visitor-panes > figure')).toHaveCount(3);
    await expect(page.locator('.story.is-scrolling')).toHaveCount(7);
    const drift = await page.evaluate(async () => {
      await document.fonts.ready;
      const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await settle();
      const stories = [...document.querySelectorAll('.story')];
      const step = Math.max(240, innerHeight * .5);
      const results = [];
      for (const [i, story] of stories.slice(0, -1).entries()) {
        const css = getComputedStyle(story);
        const stage = story.querySelector(innerWidth > 800 ? '.story-stage' : '.story-photos');
        // A native carrier preserves normal-flow coordinates while its child sticks.
        const slot = story.closest('.story-slot');
        const top = slot ? slot.offsetTop + slot.offsetHeight - story.offsetHeight : story.offsetTop;
        const offset = parseFloat(css.paddingTop)
          + parseFloat(css.getPropertyValue('--border-lines')) * parseFloat(css.lineHeight)
          + (innerWidth > 800 ? 0 : story.querySelector('.story-copy').offsetHeight + 28);
        const start = top + offset - parseFloat(getComputedStyle(stage).top);
        const count = story.querySelectorAll('.story-photos figure').length;
        for (const direction of [1, -1]) {
          scrollTo(0, start + (direction > 0 ? .3 : count - .3) * step);
          await settle();
          const next = stories[i + 1];
          const before = next.getBoundingClientRect().top;
          scrollBy(0, direction * 120);
          // Deliberately read in the same task: rAF correction cannot hide lag.
          results.push({section: i + 1, direction, drift: next.getBoundingClientRect().top - before});
          await settle();
        }
      }
      return results;
    });
    expect(drift.filter(result => Math.abs(result.drift) > 1)).toEqual([]);
    // Overlapping carriers must not paint over the preceding section's color.
    for (const slot of await page.locator('.story-slot').all()) {
      await expect(slot).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    }
  });
}

const FIXTURES = [
  'hero-layout', 'media-layout', 'buyer-quality',
  'narrative-scroll', 'print-layout', 'rendering-layout', 'gallery-viewer',
  'resize-reading', 'seasonal-runtime', 'buyer-audit', 'buyer-harden',
  'buyer-typography', 'property-details', 'listing-fallbacks',
];

for (const fixture of FIXTURES) {
  test(fixture, async ({ page, context }, testInfo) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let releaseStartup = null;
    const gatePattern = '**/tests/fixtures/seasons/**/*.webp';
    if (fixture === 'seasonal-runtime') {
      const pending = new Promise(resolve => { releaseStartup = resolve; });
      await context.route(gatePattern, async route => {
        await pending;
        await route.continue().catch(() => {});
      });
    }
    try {
      await page.goto(`/tests/${fixture}.html`);
      if (fixture === 'seasonal-runtime') {
        // Verify startup measurement waits for pending frames before letting the full suite finish.
        const results = page.locator('#results');
        await expect(results).toContainText('PASS: dial follows shared phase');
        expect(await page.locator('iframe').contentFrame().locator('body').evaluate(() => window.seasonalClock.state().running)).toBe(false);
        await expect(results).not.toContainText('FAIL: hero starts');
        releaseStartup();
        releaseStartup = null;
        await context.unroute(gatePattern);
        await expect(results).toContainText('PASS: hero starts with a few frames');
      }
      if (fixture === 'print-layout') {
        await expect(page.locator('#results')).toContainText('Ready: switch to print media');
        await page.emulateMedia({ media: 'print' });
      }
      await expect(page).toHaveTitle(/^(PASS|FAIL):/, { timeout: 170_000 });
      const results = await page.locator('#results').innerText();
      console.log(results);
      expect(results).toContain('PASS');
      expect(results).not.toMatch(/FAIL|Running…/);
      await expect(page).toHaveTitle(/^PASS:/);
      // The details fixture disables ResizeObserver; listing and visitor initialization both fail.
      expect(errors).toEqual(fixture === 'property-details' ? Array(2).fill('ResizeObserver is not a constructor') : []);
    } finally {
      if (releaseStartup) releaseStartup();
      await testInfo.attach('fixture-results', {
        body: await page.locator('#results').innerText(), contentType: 'text/plain',
      });
    }
  });
}

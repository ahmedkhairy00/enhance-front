import { expect, test } from '@playwright/test';

/**
 * Every public route, in both languages, at both widths.
 *
 * What a route has to prove before it counts as working: it renders a real heading, it does not scroll sideways,
 * it logs no error to the console, and nothing on it points at an address that does not exist.
 */

type Route = { path: string; name: string; form?: boolean };

const ROUTES: Route[] = [
  { path: '/', name: 'home' },
  { path: '/properties', name: 'properties' },
  { path: '/projects', name: 'projects' },
  { path: '/offering', name: 'offering' },
  { path: '/assistant', name: 'assistant' },
  { path: '/contact', name: 'contact' },
  { path: '/sales', name: 'sales' },
  { path: '/signup', name: 'signup', form: true },
  { path: '/admin/login', name: 'admin-login', form: true }
];

const LANGS = ['en', 'ar'];

for (const route of ROUTES) {
  for (const lang of LANGS) {
    test(`${route.name} renders in ${lang}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text());
      });
      page.on('pageerror', error => errors.push(String(error)));

      await page.addInitScript(code => localStorage.setItem('enhance.lang', code), lang);
      const response = await page.goto(route.path, { waitUntil: 'networkidle' });
      expect(response?.status(), `${route.path} answered`).toBeLessThan(400);

      const heading = page.locator('h1').first();
      await expect(heading).toBeVisible();
      expect((await heading.innerText()).trim().length, 'a heading with words in it').toBeGreaterThan(0);

      const body = (await page.locator('body').innerText()).trim();
      if (route.form) {
        // A page that is one form carries a form and its labels, not a page of prose.
        expect(await page.locator('form').count(), 'a form to fill in').toBeGreaterThan(0);
        expect(body.length, 'a form with its labels').toBeGreaterThan(40);
      } else {
        expect(body.length, 'a page with content, not an empty shell').toBeGreaterThan(200);
      }

      const overflow = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth
      }));
      expect(overflow.scroll, 'no horizontal scroll').toBeLessThanOrEqual(overflow.client + 1);

      // The gate above only sees a table that pushes the document wider. A table whose cells overlap in RTL
      // does not widen anything - the cells sit on top of each other inside the same width - so it stays green
      // while the text runs together. Measure the rendered gap between neighbouring cells instead, in the
      // reading direction, and fail when one cell's text reaches the next cell's text.
      const cellGaps = await page.evaluate(() => {
        // A cell's visible text, as the browser actually paints it: text that an element clips with
        // overflow/ellipsis cannot reach the next cell, so it is measured clipped; text that simply spills
        // out is measured where it lands, because that is the collision the gate is looking for.
        const visible = (cell: Element) => {
          let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
          for (const element of [cell, ...Array.from(cell.querySelectorAll('*'))]) {
            const own = Array.from(element.childNodes).some(node => node.nodeType === 3 && (node.textContent ?? '').trim());
            if (!own) continue;
            const range = document.createRange();
            range.selectNodeContents(element);
            const rect = range.getBoundingClientRect();
            if (!rect.width || !rect.height) continue;
            let box = rect;
            const style = getComputedStyle(element);
            if (style.overflowX !== 'visible' || style.textOverflow === 'ellipsis') {
              const clip = element.getBoundingClientRect();
              box = { left: Math.max(rect.left, clip.left), right: Math.min(rect.right, clip.right),
                top: rect.top, bottom: rect.bottom, width: 0, height: rect.height } as DOMRect;
            }
            if (box.right - box.left <= 0) continue;
            left = Math.min(left, box.left); right = Math.max(right, box.right);
            top = Math.min(top, box.top); bottom = Math.max(bottom, box.bottom);
          }
          return right > left ? { left, right, top, bottom, width: right - left, height: bottom - top } : null;
        };
        const rtl = document.documentElement.getAttribute('dir') === 'rtl';
        const gaps: { where: string; gap: number }[] = [];
        for (const row of Array.from(document.querySelectorAll('tr'))) {
          const boxes = Array.from(row.querySelectorAll('th, td'))
            .filter(cell => cell.getBoundingClientRect().width > 0)
            .map(visible)
            .filter((box): box is NonNullable<typeof box> => box !== null);
          for (let i = 1; i < boxes.length; i++) {
            const previous = boxes[i - 1];
            const next = boxes[i];
            // Only cells that share a line are neighbours in the reading direction. On a phone the same table
            // stacks its cells into a list, and two stacked cells have no horizontal gap to measure.
            const shared = Math.min(previous.bottom, next.bottom) - Math.max(previous.top, next.top);
            if (shared < Math.min(previous.height, next.height) * 0.5) continue;
            // In Arabic the next cell sits to the left, so the gap runs from its right edge to the previous left.
            const gap = rtl ? previous.left - next.right : next.left - previous.right;
            gaps.push({ where: `row ${row.rowIndex} cell ${i}`, gap: Math.round(gap * 10) / 10 });
          }
        }
        return gaps;
      });
      const tight = cellGaps.filter(cell => cell.gap < 2);
      expect(tight, `neighbouring cells keep their distance: ${JSON.stringify(tight.slice(0, 4))}`).toHaveLength(0);

      const dir = await page.evaluate(() => document.documentElement.getAttribute('dir'));
      expect(dir, 'Arabic reads right to left').toBe(lang === 'ar' ? 'rtl' : 'ltr');

      expect(errors, `console errors on ${route.path} (${lang})`).toEqual([]);
    });
  }
}

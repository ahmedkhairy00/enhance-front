/**
 * What the run measures, and why each number is the one that catches a real defect.
 *
 * paintMs      - from the document's own time origin to the first frame where the body actually paints
 *                readable text (innerText, which ignores hidden text). This is the number that caught the
 *                People and dashboard screens taking ~8s to show anything after a hard reload.
 * fcpMs        - the browser's First Contentful Paint, as a second opinion on the same question.
 * domReadyMs   - DOMContentLoaded, so a slow paint can be told apart from a slow document.
 * blankWhileReadyMs - time between the document being complete in the DOM (app-root filled) and the first
 *                painted text: a page that is ready but invisible.
 * docScroll/clientWidth - the horizontal overflow measurement: layout width against viewport width.
 * offenders    - the elements that actually stick out, so a failure names the culprit and not just a number.
 * hiddenCount  - text-bearing elements that are laid out but invisible (opacity 0 / visibility hidden) after
 *                the page has settled, plus the root's own computed visibility.
 */

export const probeScript = `
(() => {
  const p = { t0: performance.now(), paintMs: null, contentMs: null, fcpMs: null, domReadyMs: null,
              rootFilledMs: null, blankWhileReadyMs: null, contentWhileReadyMs: null, hiddenWhileTextMs: 0,
              textLen: 0, rootLen: 0, rootVisibility: null };
  Object.defineProperty(window, '__probe', { value: p, writable: false, configurable: true });
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') p.fcpMs = Math.round(e.startTime);
    }).observe({ type: 'paint', buffered: true });
  } catch {}
  document.addEventListener('DOMContentLoaded', () => { p.domReadyMs = Math.round(performance.now()); });
  let hiddenSince = null;
  const tick = () => {
    try {
      const body = document.body;
      const root = document.querySelector('app-root');
      const txt = body ? (body.innerText || '').trim() : '';
      if (root) {
        p.rootLen = Math.max(p.rootLen, root.innerHTML.length);
        if (p.rootFilledMs === null && root.innerHTML.trim().length > 200) p.rootFilledMs = Math.round(performance.now());
      }
      const rs = root ? getComputedStyle(root) : null;
      if (rs) p.rootVisibility = rs.visibility + '/' + rs.opacity;
      const invisible = rs && (rs.visibility === 'hidden' || rs.opacity === '0');
      if (txt.length >= 20 && invisible) {
        if (hiddenSince === null) hiddenSince = performance.now();
        p.hiddenWhileTextMs = Math.round(performance.now() - hiddenSince);
      } else if (!invisible) {
        hiddenSince = null;
      }
      if (p.paintMs === null && txt.length >= 20) {
        p.paintMs = Math.round(performance.now());
        p.textLen = txt.length;
        if (p.rootFilledMs !== null) p.blankWhileReadyMs = Math.max(0, p.paintMs - p.rootFilledMs);
      }
      if (p.contentMs === null && txt.length >= 600) {
        p.contentMs = Math.round(performance.now());
        if (p.rootFilledMs !== null) p.contentWhileReadyMs = Math.max(0, p.contentMs - p.rootFilledMs);
      }
      if (p.paintMs !== null && p.textLen < txt.length) p.textLen = txt.length;
    } catch {}
    if (p.contentMs === null && performance.now() < 25000) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();
`;

/** Runs in the page. Kept self-contained so page.evaluate can serialise it. */
export function collectOverflow() {
  const de = document.documentElement;
  const body = document.body;
  const vw = de.clientWidth;
  /** An ancestor that clips or scrolls sideways means the page itself does not overflow because of this. */
  const insideScroller = (el: Element) => {
    let n: Element | null = el.parentElement;
    while (n && n !== document.documentElement) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll|hidden|clip)/.test(cs.overflowX)) return true;
      n = n.parentElement;
    }
    return false;
  };
  const offenders: Array<{ tag: string; cls: string; w: number; left: number; right: number; inScroller: boolean; text: string }> = [];
  for (const el of Array.from(document.querySelectorAll('body *'))) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    // A drawing surface (an inline SVG, a map tile) is not a layout that sticks out of the page.
    if (el.tagName.toLowerCase() === 'svg' || el.closest('svg') || el.closest('.leaflet-container')) continue;
    if (r.right > vw + 1 || r.left < -1) {
      offenders.push({
        tag: el.tagName.toLowerCase(),
        cls: (typeof el.className === 'string' ? el.className : '').slice(0, 60),
        w: Math.round(r.width),
        left: Math.round(r.left),
        right: Math.round(r.right),
        inScroller: insideScroller(el),
        text: (el as HTMLElement).innerText ? (el as HTMLElement).innerText.trim().slice(0, 45) : ''
      });
    }
  }
  offenders.sort((a, b) => b.right - a.right);
  return {
    vw,
    docScroll: de.scrollWidth,
    bodyScroll: body ? body.scrollWidth : 0,
    offenderCount: offenders.length,
    outsideScroller: offenders.filter(o => !o.inScroller).length,
    offenders: offenders.slice(0, 10)
  };
}

/** Runs in the page: text that is laid out but not painted, plus the shell's own computed style. */
export function collectHidden() {
  const out: Array<{ tag: string; cls: string; op: string; vis: string; text: string }> = [];
  for (const el of Array.from(document.querySelectorAll('main *, app-root *'))) {
    if (el.children.length > 0) continue;
    const txt = (el.textContent || '').trim();
    if (txt.length < 2) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 8) continue;
    if (el.closest('[aria-hidden="true"], [hidden], .sr-only, .visually-hidden')) continue;
    if (cs.opacity === '0' || cs.visibility === 'hidden') {
      out.push({
        tag: el.tagName.toLowerCase(),
        cls: (typeof el.className === 'string' ? el.className : '').slice(0, 50),
        op: cs.opacity,
        vis: cs.visibility,
        text: txt.slice(0, 45)
      });
    }
  }
  const root = document.querySelector('app-root');
  const main = document.querySelector('main');
  const rs = root ? getComputedStyle(root) : null;
  const ms = main ? getComputedStyle(main) : null;
  return {
    count: out.length,
    sample: out.slice(0, 8),
    rootStyle: rs ? `${rs.visibility}/${rs.opacity}/${rs.display}` : 'no app-root',
    mainStyle: ms ? `${ms.visibility}/${ms.opacity}/${ms.display}` : 'no main'
  };
}

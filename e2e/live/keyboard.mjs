// Step 17: focus, empty submits, contrast and reduced motion, measured rather than eyeballed.
import { chromium } from 'playwright';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const SLUG = 'harness-live';
const SCREENS = (process.env.SCREENS ?? 'dashboard,backoffice,properties/new,contracts/new').split(',');
const token = (await (await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tenant': SLUG },
  body: JSON.stringify({ email: 'harness-live@example.com', password: 'Harness-Pass1' }) })).json()).token;

const browser = await chromium.launch();
const rows = [], problems = [];
for (const screen of SCREENS) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(([t]) => { localStorage.setItem('enhance.token', t); localStorage.setItem('enhance.lang', 'en'); }, [token]);
  const page = await ctx.newPage();
  await page.goto(`${FRONT}/admin/${screen}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);

  // 1. focus: a real Tab walk, not a walk of the DOM order. The browser decides where Tab goes, so a tabindex that
  // reorders the page, a dialog that traps focus or a control that cannot be reached at all shows up here and nowhere
  // else. What it still cannot see: a screen reader's reading order, and anything reachable only by a pointer.
  const walk = { stops: [], invisible: [], trapped: null, escaped: false };
  await page.evaluate(() => document.body.focus());
  const seen = new Map();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const style = getComputedStyle(el);
      const indicator = (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0)
        || style.boxShadow !== 'none' || style.textDecorationLine.includes('underline');
      const dialog = el.closest('[role="dialog"], .dialog');
      return {
        key: `${el.tagName}:${el.id}:${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}`,
        tag: el.tagName.toLowerCase(),
        label: (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').trim().slice(0, 36),
        indicator,
        inDialog: Boolean(dialog),
      };
    });
    if (!stop) { walk.escaped = true; break; }
    // Tab wrapping round to the start of the page is normal; a trap is focus coming back to the same control while
    // that control sits inside a dialog, which is how a modal keeps a keyboard user from ever reaching the page again.
    if (seen.has(stop.key)) {
      if (stop.inDialog) walk.trapped = { at: i, label: stop.label || stop.tag, firstSeen: seen.get(stop.key) };
      walk.wrappedAt = i;
      break;
    }
    seen.set(stop.key, i);
    walk.stops.push(stop);
    if (!stop.indicator) walk.invisible.push(stop);
  }
  rows.push({ screen, what: 'real Tab walk', value: `${walk.stops.length} stops${walk.trapped ? `, TRAP inside a dialog: focus returned to "${walk.trapped.label}" after ${walk.trapped.at} stops (first seen at ${walk.trapped.firstSeen})` : walk.wrappedAt !== undefined ? ', no trap (Tab wrapped to the top of the page, which is normal)' : ', no trap'}${walk.invisible.length ? `, ${walk.invisible.length} without a visible indicator` : ', every stop visible'}`, detail: walk.invisible.slice(0, 4).map((s) => `${s.tag}:${s.label}`).join(' | ') });
  if (walk.invisible.length) problems.push(`${screen}: ${walk.invisible.length} Tab stop(s) with no visible focus indicator (${walk.invisible.slice(0, 3).map((s) => s.label || s.tag).join(', ')})`);
  if (walk.trapped) problems.push(`${screen}: focus is trapped - it returned to "${walk.trapped.label}" after ${walk.trapped.at} stops`);

  // 2. an empty submit: the first invalid field should take focus, carry aria-invalid and be described by an alert
  // A real submit: the form that holds a required field, submitted the way the browser would. A label match picks
  // "Add a link" and "Add a slide" on most screens, which validate nothing and prove nothing.
  const submit = await page.evaluate(() => {
    const forms = [...document.querySelectorAll('form')].filter((f) => f.querySelector('[required]'));
    const filled = [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]), textarea')]
      .some((el) => (el.value || '').trim().length > 0 && el.offsetParent !== null);
    if (!forms.length) return { skipped: 'no form on this screen holds a required field' };
    if (filled) return { skipped: 'the form already holds values' };
    const form = forms[0];
    const control = form.querySelector('button[type="submit"], input[type="submit"], button:not([type="button"])');
    if (control) { control.click(); return { clicked: (control.textContent || control.value || 'submit').trim().slice(0, 30) }; }
    if (typeof form.requestSubmit === 'function') { form.requestSubmit(); return { clicked: 'form.requestSubmit()' }; }
    return { skipped: 'the form has no submit control' };
  });
  await page.waitForTimeout(1500);
  const state = await page.evaluate(() => {
    const active = document.activeElement;
    const alerts = [...document.querySelectorAll('[role="alert"], .field__error, .problem')].map((a) => (a.textContent || '').trim()).filter(Boolean);
    return { focusedTag: active?.tagName.toLowerCase(), focusedInvalid: active?.getAttribute('aria-invalid'), alerts: alerts.slice(0, 3) };
  });
  rows.push({ screen, what: `empty submit (${submit?.clicked ?? submit?.skipped ?? 'no submit button on the screen'})`, value: submit?.clicked ? `focus on ${state.focusedTag} aria-invalid=${state.focusedInvalid}; alerts: ${JSON.stringify(state.alerts)}` : 'not applicable', detail: '' });
  if (submit && (state.focusedTag === 'body' || state.alerts.length === 0)) problems.push(`${screen}: an empty submit left focus on ${state.focusedTag} and said ${JSON.stringify(state.alerts)}`);

  // 3. contrast: every visible text element against the background it actually sits on
  const contrast = await page.evaluate(() => {
    const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
    const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const bgOf = (el) => { let node = el; while (node) { const c = parse(getComputedStyle(node).backgroundColor); if (c && c.a > 0.5) return c; node = node.parentElement; } return { r: 255, g: 255, b: 255, a: 1 }; };
    const bad = [];
    for (const el of document.querySelectorAll('p, span, a, h1, h2, h3, li, td, th, button, label, dt, dd')) {
      const text = (el.textContent || '').trim();
      if (!text || el.children.length > 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none' || parseFloat(style.opacity) === 0) continue;
      const fg = parse(style.color); if (!fg) continue;
      const bg = bgOf(el);
      const L1 = lum(fg), L2 = lum(bg);
      const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const size = parseFloat(style.fontSize), bold = parseInt(style.fontWeight, 10) >= 700;
      const large = size >= 24 || (size >= 18.66 && bold);
      const need = large ? 3 : 4.5;
      if (ratio < need) bad.push({ text: text.slice(0, 30), ratio: Math.round(ratio * 100) / 100, need, size });
    }
    return bad;
  });
  rows.push({ screen, what: 'contrast pairs below the ratio', value: contrast.length ? `${contrast.length} below` : 'none below 4.5 (3 for large text)', detail: contrast.slice(0, 4).map((c) => `"${c.text}" ${c.ratio}:1`).join(' | ') });
  if (contrast.length) problems.push(`${screen}: ${contrast.length} text/background pair(s) below the ratio (worst ${contrast[0].ratio}:1 "${contrast[0].text}")`);

  // 4. reduced motion, with the context already set to reduce
  const motion = await page.evaluate(() => {
    const running = [...document.querySelectorAll('*')].filter((el) => {
      const s = getComputedStyle(el);
      const dur = Math.max(...(s.animationDuration || '0s').split(',').map((d) => parseFloat(d) || 0));
      const trans = Math.max(...(s.transitionDuration || '0s').split(',').map((d) => parseFloat(d) || 0));
      return (s.animationName !== 'none' && dur > 0.05) || trans > 0.05;
    });
    return running.length;
  });
  rows.push({ screen, what: 'elements still animating under reduced motion', value: String(motion), detail: '' });
  if (motion > 0) problems.push(`${screen}: ${motion} element(s) still animate or transition with prefers-reduced-motion: reduce`);

  await ctx.close();
}
await browser.close();
console.log('| screen | what | measurement | examples |');
console.log('| --- | --- | --- | --- |');
for (const r of rows) console.log(`| ${r.screen} | ${r.what} | ${r.value} | ${r.detail} |`);
console.log(problems.length ? `\nPROBLEMS (${problems.length}):\n- ${problems.join('\n- ')}` : '\nno problems found.');

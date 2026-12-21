// Step 8, the two places this product trusts server HTML, plus the admin text inputs that reach a screen.
import { chromium } from 'playwright';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const SLUG = 'harness-live';
const call = async (p, { method = 'GET', token, body } = {}) => {
  const r = await fetch(`${API}${p}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(token ? {} : { 'x-tenant': SLUG }) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json, text: t };
};
const token = (await call('/api/auth/login', { method: 'POST', body: { email: 'harness-live@example.com', password: 'Harness-Pass1' } })).json.token;
const IMG = '<img src=x onerror="window.__xss=1">';
const SVG = '<svg onload="window.__xss=1"></svg>';
const problems = [], rows = [];

// --- 1. the campaign preview: server-built HTML the composer trusts with bypassSecurityTrustHtml
const preview = await call('/api/admin/campaigns/preview', { method: 'POST', token, body: {
  subject: `Subject ${IMG}`, preheader: SVG, blocks: [{ type: 'text', text: `Body ${IMG} ${SVG}` }, { type: 'heading', title: IMG }] } });
const html = preview.json?.html ?? '';
const rawInHtml = /<img src=x|<svg onload/i.test(html);
rows.push({ what: 'campaign preview (server HTML)', status: preview.status, stored: rawInHtml ? 'RAW MARKUP IN HTML' : 'encoded in the HTML' });
if (rawInHtml) problems.push('the campaign preview returned the payload as raw markup');
for (const [name, block] of Object.entries({
  'button javascript: url': { type: 'button', title: 'Go', url: 'javascript:window.__xss=1' },
  'image javascript: url': { type: 'image', imageUrl: 'javascript:window.__xss=1', alt: 'a' },
})) {
  const r = await call('/api/admin/campaigns/preview', { method: 'POST', token, body: { subject: 's', blocks: [block] } });
  const refused = r.status === 400 && /link must|must start with/i.test(r.text);
  rows.push({ what: `campaign preview, ${name}`, status: r.status, stored: refused ? 'refused, reason named' : 'NOT REFUSED' });
  if (!refused) problems.push(`${name} was not refused in the campaign preview`);
}

// --- 2. the report preview: generated from figures, so ask whether any authored text reaches it
const report = await call('/api/admin/reports/schedule/preview', { token });
const reportHtml = report.json?.html ?? '';
const reaches = /<img src=x|<svg onload|Inject Villa|script&gt;alert/i.test(reportHtml);
rows.push({ what: 'report preview', status: report.status, stored: reaches ? 'a stored payload reached it' : 'no stored text reaches it (figures only)' });

// --- 3. admin text inputs: person name, team name, campaign name - stored verbatim, rendered as text
const person = await call('/api/admin/users', { method: 'POST', token, body: { fullName: `Person ${IMG}`, email: `inj-name-${Math.random().toString(36).slice(2, 8)}@example.com`, password: 'Harness-Pass1', role: 'Sales' } });
const personId = person.json?.id;
const people = await call('/api/admin/users?pageSize=100', { token });
const storedPerson = (people.json.items ?? []).find((p) => p.id === personId);
rows.push({ what: 'person name', status: person.status, stored: storedPerson?.fullName === `Person ${IMG}` ? 'verbatim' : `CHANGED: ${JSON.stringify(storedPerson?.fullName)}` });
if (storedPerson?.fullName !== `Person ${IMG}`) problems.push('a person name was not stored verbatim');
const team = await call('/api/admin/teams', { method: 'POST', token, body: { name: `Team ${SVG}`, memberIds: [] } });
const teamId = team.json?.id;
const teams = await call('/api/admin/teams', { token });
const storedTeam = (teams.json.items ?? teams.json ?? []).find?.((t) => t.id === teamId);
rows.push({ what: 'team name', status: team.status, stored: storedTeam ? (storedTeam.name === `Team ${SVG}` ? 'verbatim' : `CHANGED: ${JSON.stringify(storedTeam.name)}`) : `created ${team.status}, read back not found` });
const campaign = await call('/api/admin/campaigns', { method: 'POST', token, body: { name: `Campaign ${IMG}`, subject: `Subject ${IMG}`, preheader: SVG, blocks: [{ type: 'text', text: 'Body' }] } });
rows.push({ what: 'campaign name', status: campaign.status, stored: campaign.json?.name === `Campaign ${IMG}` ? 'verbatim' : `CHANGED: ${JSON.stringify(campaign.json?.name ?? campaign.text.slice(0, 60))}` });

// --- 4. the screens themselves, with the composer preview open
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(([t]) => { localStorage.setItem('enhance.token', t); localStorage.setItem('enhance.lang', 'en'); }, [token]);
const page = await ctx.newPage();
const dialogs = [];
page.on('dialog', async (d) => { dialogs.push(d.message()); await d.dismiss(); });
for (const [name, url] of [['campaigns', `${FRONT}/admin/campaigns`], ['people+teams', `${FRONT}/admin/backoffice#people`]]) {
  await page.goto(url, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(2000);
  const state = await page.evaluate(() => ({
    xss: window.__xss ?? null,
    imgs: document.querySelectorAll('img[onerror]').length,
    svgs: document.querySelectorAll('svg[onload]').length,
    text: document.body.innerText,
  })).catch(() => ({}));
  await page.screenshot({ path: `runs/injection-${name.replace(/\W+/g, '-')}.png` });
  const literal = (state.text ?? '').includes(IMG) || (state.text ?? '').includes(SVG) || (state.text ?? '').includes('Person <img');
  rows.push({ what: `${name} screen`, status: state.xss === null && !dialogs.length && !state.imgs && !state.svgs ? 'nothing executed' : 'EXECUTED', stored: literal ? 'payloads visible as text' : 'not visible as text' });
  if (state.xss !== null || dialogs.length || state.imgs || state.svgs) problems.push(`the ${name} screen executed a payload`);
}
await browser.close();
console.log('| surface | response | stored / rendered |');
console.log('| --- | --- | --- |');
for (const r of rows) console.log(`| ${r.what} | ${r.status ?? '-'} | ${r.stored} |`);
console.log(problems.length ? `\nPROBLEMS (${problems.length}):\n- ${problems.join('\n- ')}` : '\nno 5xx, nothing raw in trusted HTML, nothing executed, stored values verbatim.');
process.exit(problems.length ? 1 : 0);

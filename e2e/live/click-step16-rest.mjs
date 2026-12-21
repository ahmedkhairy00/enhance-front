// Step 16, remaining flows in one session: the privilege toggle (once that changes something, once that must be
// refused) and the two parameterised screens (a unit by id, a contract by id) - every click confirmed by a re-read
// from the API, never by the screen.
import { chromium } from 'playwright';
const FRONT = process.env.FRONT_BASE ?? 'https://enhance-front.vercel.app';
const API = 'https://enahnce.runasp.net';
const SLUG = 'harness-live';
const rows = [];
const say = (...a) => console.log(...a);
const call = async (path, { method = 'GET', token, body, anonymous = false } = {}) => {
  const r = await fetch(`${API}${path}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...(anonymous ? { 'x-tenant': SLUG } : {}) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json, text: t };
};
const login = (await call('/api/auth/login', { method: 'POST', anonymous: true, body: { email: 'harness-live@example.com', password: 'Harness-Pass1' } })).json;
const token = login.token;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addInitScript(([t]) => localStorage.setItem('enhance.token', t), [token]);
const page = await context.newPage();
const waitFor = (re, method) => page.waitForResponse((r) => re.test(r.url()) && (!method || r.request().method() === method), { timeout: 15000 }).catch(() => null);

// ---------------------------------------------------------------- A. privilege toggle
try {
  await page.goto(`${FRONT}/admin/backoffice#privileges`, { waitUntil: 'networkidle' });
  await page.locator('#privilegeRole').waitFor({ timeout: 20000 });
  const roleSelect = page.locator('#privilegeRole');
  const roleOptions = await roleSelect.locator('option').evaluateAll((n) => n.map((o) => ({ value: o.value, text: o.textContent.trim() })));
  const editorRole = roleOptions.find((o) => /^editor/i.test(o.text));
  say('A roles offered:', JSON.stringify(roleOptions.map((o) => o.text)));
  await roleSelect.selectOption(editorRole.value);
  await page.waitForTimeout(1500);

  const rolePayload = async () => (await call(`/api/admin/permissions/role/${encodeURIComponent(editorRole.value)}`, { token })).json;
  const before = await rolePayload();
  const pick = before.components.find((c) => c.visible);
  say('A target privilege:', pick.key, '|', pick.label, '| visible before =', pick.visible);

  const switchFor = (label) => page.getByRole('switch', { name: label, exact: true }).first();
  const sw = switchFor(pick.label);
  say('A switch found on screen:', await sw.count());
  let resp = waitFor(/\/api\/admin\/permissions\/role\//, 'PUT');
  await sw.click();
  let r = await resp;
  const afterOff = await rolePayload();
  const off = afterOff.components.find((c) => c.key === pick.key);
  say('A click off ->', r?.status(), '| re-read visible =', off?.visible);
  rows.push({ flow: 'privilege toggle (role Editor)', control: `switch ${pick.label}`, request: `PUT /api/admin/permissions/role/${editorRole.value}/${pick.key}`, response: r?.status(), reread: `role/${editorRole.value} ${pick.key}.visible=${off?.visible}`, verdict: off?.visible === false ? 'pass' : 'FAIL' });
  await page.screenshot({ path: 'runs/step16-privileges-off.png' });

  resp = waitFor(/\/api\/admin\/permissions\/role\//, 'PUT');
  await sw.click();
  r = await resp;
  const afterOn = await rolePayload();
  const on = afterOn.components.find((c) => c.key === pick.key);
  say('A click back on ->', r?.status(), '| re-read visible =', on?.visible);
  rows.push({ flow: 'privilege toggle (role Editor), restored', control: `switch ${pick.label}`, request: `PUT /api/admin/permissions/role/${editorRole.value}/${pick.key}`, response: r?.status(), reread: `role/${editorRole.value} ${pick.key}.visible=${on?.visible}`, verdict: on?.visible === true ? 'pass' : 'FAIL' });

  // The refusal: the workspace owner cannot be restricted, and the screen says so instead of the switch reading broken.
  const people = (await call('/api/admin/users?pageSize=50', { token })).json;
  const list = people.items ?? people.users ?? people;
  const owner = (Array.isArray(list) ? list : []).find((p) => /Harness Admin/i.test(p.fullName ?? p.name ?? ''));
  say('A owner account:', owner?.id, owner?.fullName);
  await page.getByRole('tab', { name: /by person/i }).click();
  await page.waitForTimeout(500);
  const personSelect = page.locator('#privilegePerson');
  const personOptions = await personSelect.locator('option').evaluateAll((n) => n.map((o) => ({ value: o.value, text: o.textContent.trim() })));
  const ownerOption = personOptions.find((o) => /harness admin/i.test(o.text));
  say('A people offered:', JSON.stringify(personOptions.map((o) => o.text).slice(0, 8)));
  await personSelect.selectOption(ownerOption.value);
  await page.waitForTimeout(1800);
  const userBefore = (await call(`/api/admin/permissions/user/${ownerOption.value}`, { token })).json;
  const userPick = (userBefore.components ?? []).find((c) => c.visible);
  const ownerSwitch = switchFor(userPick.label);
  say('A owner switch:', userPick.key, userPick.label, '| on screen:', await ownerSwitch.count());
  resp = waitFor(/\/api\/admin\/permissions\/user\//, 'PUT');
  await ownerSwitch.click();
  r = await resp;
  await page.waitForTimeout(1200);
  const userAfter = (await call(`/api/admin/permissions/user/${ownerOption.value}`, { token })).json;
  const still = (userAfter.components ?? []).find((c) => c.key === userPick.key);
  const noticeText = (await page.locator('.privileges, .panel#privileges').first().innerText().catch(() => '')).split('\n').filter((l) => /owner|refus|hidden|cannot/i.test(l)).slice(0, 3);
  const switchState = await ownerSwitch.getAttribute('aria-checked');
  say('A refused click ->', r?.status(), '| re-read visible =', still?.visible, '| switch aria-checked =', switchState);
  say('A page said:', JSON.stringify(noticeText));
  rows.push({ flow: 'privilege toggle refused (owner)', control: `switch ${userPick.label} for the owner`, request: `PUT /api/admin/permissions/user/${ownerOption.value}/${userPick.key}`, response: r?.status(), reread: `user visible=${still?.visible}, switch aria-checked=${switchState}`, verdict: (r && r.status() >= 400 && still?.visible === true) ? 'pass (refused, nothing moved)' : 'FAIL' });
  await page.screenshot({ path: 'runs/step16-privileges-refused.png' });
} catch (e) { say('A THREW:', e.message); rows.push({ flow: 'privilege toggle', verdict: 'THREW ' + e.message }); }

// ---------------------------------------------------------------- B. unit editor, by id
const villa = 'd83b2cfa-93d0-44cc-a953-c86b743dcf3d';
try {
  const readUnit = async () => (await call(`/api/admin/properties/${villa}`, { token })).json;
  const start = await readUnit();
  say('\nB unit price before:', start.price);
  await page.goto(`${FRONT}/admin/properties/${villa}`, { waitUntil: 'networkidle' });
  await page.getByLabel(/price/i).first().waitFor({ timeout: 20000 });
  const price = page.getByLabel(/price/i).first();
  const saveBtn = page.getByRole('button', { name: /save the unit|create the unit/i }).first();

  // Refused first: an empty required field must be named and the form must stay usable.
  const typed = '2000123';
  await price.fill('');
  await saveBtn.click();
  await page.waitForTimeout(1200);
  const problems = await page.locator('.field__error, .problem, [role=alert]').allInnerTexts().catch(() => []);
  const stillThere = await price.inputValue();
  const formUsable = (await page.getByLabel(/title/i).first().inputValue().catch(() => '')).length > 0;
  say('B refused save: errors =', JSON.stringify(problems.map((p) => p.trim()).filter(Boolean).slice(0, 3)), '| form still usable =', formUsable);
  rows.push({ flow: 'unit editor save refused (empty price)', control: 'Save the unit', request: '(none - refused in the form)', response: '-', reread: `error shown=${JSON.stringify(problems.map((p) => p.trim()).filter(Boolean).slice(0, 2))}, title still "${formUsable}"`, verdict: problems.length && formUsable ? 'pass' : 'FAIL' });

  await price.fill(typed);
  const putResp = waitFor(new RegExp(`/api/admin/properties/${villa}`), 'PUT');
  await saveBtn.click();
  const pr = await putResp;
  const afterSave = await readUnit();
  say('B save ->', pr?.status(), '| re-read price =', afterSave.price);
  rows.push({ flow: 'unit editor save', control: 'Save the unit (price 2000123)', request: `PUT /api/admin/properties/${villa}`, response: pr?.status(), reread: `price=${afterSave.price}`, verdict: Number(afterSave.price) === 2000123 ? 'pass' : 'FAIL' });
  await page.screenshot({ path: 'runs/step16-unit-editor.png' });

  await price.fill(String(start.price).replace(/\.00$/, ''));
  const putBack = waitFor(new RegExp(`/api/admin/properties/${villa}`), 'PUT');
  await saveBtn.click();
  const pb = await putBack;
  const restored = await readUnit();
  say('B restore ->', pb?.status(), '| re-read price =', restored.price);
  rows.push({ flow: 'unit editor save (restored)', control: `Save the unit (price ${start.price})`, request: `PUT /api/admin/properties/${villa}`, response: pb?.status(), reread: `price=${restored.price}`, verdict: Number(restored.price) === Number(start.price) ? 'pass' : 'FAIL' });
} catch (e) { say('B THREW:', e.message); rows.push({ flow: 'unit editor', verdict: 'THREW ' + e.message }); }

// ---------------------------------------------------------------- C. contract editor, by id (created first)
try {
  await page.goto(`${FRONT}/admin/contracts/new`, { waitUntil: 'networkidle' });
  await page.getByLabel(/^name/i).first().waitFor({ timeout: 20000 });
  const names = page.getByLabel(/^name/i);
  say('\nC name fields on the new-contract form:', await names.count());
  await names.nth(0).fill('Harness Seller');
  await names.nth(1).fill('Harness Buyer');
  await page.getByLabel(/total amount/i).first().fill('1500000');
  const unitSelect = page.locator('#contract-unit');
  const unitOptions = await unitSelect.locator('option').evaluateAll((n) => n.map((o) => ({ value: o.value, text: o.textContent.trim() })));
  const villaOption = unitOptions.find((o) => /harness villa/i.test(o.text));
  if (villaOption) await unitSelect.selectOption(villaOption.value);
  say('C unit options:', JSON.stringify(unitOptions.map((o) => o.text).slice(0, 6)), '| chose:', villaOption?.text);
  const post = waitFor(/\/api\/admin\/contracts$/, 'POST');
  await page.getByRole('button', { name: /save contract/i }).first().click();
  const cr = await post;
  await page.waitForTimeout(1800);
  const createdId = (await page.url()).match(/contracts\/([0-9a-f-]{36})/)?.[1];
  const detail = createdId ? (await call(`/api/admin/contracts/${createdId}`, { token })).json : null;
  say('C create ->', cr?.status(), '| id =', createdId, '| re-read buyer =', detail?.buyerName, '| total =', detail?.totalAmount);
  rows.push({ flow: 'contract editor create (parameterised screen reached by id)', control: 'Save contract', request: 'POST /api/admin/contracts', response: cr?.status(), reread: `contracts/${createdId} buyerName=${detail?.buyerName} totalAmount=${detail?.totalAmount}`, verdict: (cr?.status() === 200 || cr?.status() === 201) && detail?.buyerName === 'Harness Buyer' ? 'pass' : 'FAIL' });
  await page.screenshot({ path: 'runs/step16-contract-editor.png' });

  if (createdId) {
    const total = page.getByLabel(/total amount/i).first();
    await total.fill('1500100');
    const put = waitFor(new RegExp(`/api/admin/contracts/${createdId}`), 'PUT');
    await page.getByRole('button', { name: /save contract/i }).first().click();
    const pr = await put;
    const after = (await call(`/api/admin/contracts/${createdId}`, { token })).json;
    say('C save on the by-id screen ->', pr?.status(), '| re-read total =', after?.totalAmount);
    rows.push({ flow: 'contract editor save (by id)', control: 'Save contract (total 1500100)', request: `PUT /api/admin/contracts/${createdId}`, response: pr?.status(), reread: `totalAmount=${after?.totalAmount}`, verdict: Number(after?.totalAmount) === 1500100 ? 'pass' : 'FAIL' });
    await total.fill('1500000');
    const put2 = waitFor(new RegExp(`/api/admin/contracts/${createdId}`), 'PUT');
    await page.getByRole('button', { name: /save contract/i }).first().click();
    const pr2 = await put2;
    const after2 = (await call(`/api/admin/contracts/${createdId}`, { token })).json;
    rows.push({ flow: 'contract editor save (restored)', control: 'Save contract (total 1500000)', request: `PUT /api/admin/contracts/${createdId}`, response: pr2?.status(), reread: `totalAmount=${after2?.totalAmount}`, verdict: Number(after2?.totalAmount) === 1500000 ? 'pass' : 'FAIL' });
  }
} catch (e) { say('C THREW:', e.message); rows.push({ flow: 'contract editor', verdict: 'THREW ' + e.message }); }

say('\n| flow | control | request | response | re-read | verdict |');
say('| --- | --- | --- | --- | --- | --- |');
for (const r of rows) say(`| ${r.flow} | ${r.control ?? ''} | ${r.request ?? ''} | ${r.response ?? ''} | ${r.reread ?? ''} | ${r.verdict} |`);
await browser.close();
process.exit(rows.every((r) => /^pass/.test(r.verdict ?? '')) ? 0 : 1);

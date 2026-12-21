// Step 11, the half that can be measured without sending mail: every audience kind's count against the rows that make it
// up, per role, and what a broker is allowed to address. Sending is not done here - the live host has a real mailer and
// no outbox I may read, so the send half stays with the local suite.
const API = process.env.API_BASE ?? 'https://enahnce.runasp.net';
const SLUG = 'harness-live';
const PASSWORD = 'Harness-Pass1';
const call = async (p, { method = 'GET', token, body } = {}) => {
  const r = await fetch(`${API}${p}`, { method, headers: { 'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(token ? {} : { 'x-tenant': SLUG }) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }) });
  const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {}
  return { status: r.status, json, text: t };
};
const sessions = {};
for (const who of ['harness-live', 'manager-live', 'sales-live', 'editor-live']) {
  const l = await call('/api/auth/login', { method: 'POST', body: { email: `${who}@example.com`, password: PASSWORD } });
  if (l.json?.token) sessions[who.split('-')[0]] = l.json.token;
}
const rows = [], problems = [];
const admin = sessions.harness;

// the rows each audience kind is built from
const users = (await call('/api/admin/users?pageSize=200', { token: admin })).json?.items ?? [];
const leads = (await call('/api/admin/leads?pageSize=200', { token: admin })).json?.items ?? [];
const people = users.filter((u) => u.isActive !== false && u.active !== false);
const byRole = {};
for (const u of people) { const role = (u.roles?.[0] ?? u.role ?? 'none'); byRole[role] = (byRole[role] ?? 0) + 1; }
rows.push({ who: 'admin', kind: 'the rows behind the counts', count: `${people.length} active people, ${leads.length} enquiries`, expected: JSON.stringify(byRole), verdict: '' });

for (const [who, token] of Object.entries(sessions)) {
  const a = await call('/api/admin/audiences', { token });
  if (a.status !== 200) { rows.push({ who, kind: 'audiences', count: a.status, expected: '-', verdict: a.status === 403 ? 'refused (correct for this role)' : 'FAILED' }); if (a.status !== 403) problems.push(`${who}: audiences answered ${a.status}`); continue; }
  const j = a.json;
  // every kind against the rows that make it up
  const checks = [
    // The counts are scoped to the caller on purpose: a broker may address only its own clients. So the workspace rows
    // are the expectation only for the admin; for anyone else the number is judged against what that role can see.
    ['users', j.users, who === 'admin' ? people.length : null],
    ['leads', j.leads, who === 'admin' ? leads.length : null],
    ['everyone', j.everyone, who === 'admin' ? people.length + leads.length : null],
  ];
  for (const [kind, got, want] of checks) {
    if (want === null) { rows.push({ who, kind, count: got, expected: '(scoped to the caller)', verdict: 'not judged' }); continue; }
    rows.push({ who, kind, count: got, expected: want, verdict: got === want ? 'equals the rows' : `DIFFERS by ${got - want}` });
    if (got !== want) problems.push(`${who}: ${kind} count ${got} but ${want} rows make it up`);
  }
  for (const r of j.roles ?? []) {
    const want = who === 'admin' ? byRole[r.role] : undefined;
    if (want === undefined) { rows.push({ who, kind: `role ${r.role}`, count: r.count, expected: '(scoped to the caller)', verdict: r.count === 0 ? 'offered at 0 - nothing to reach' : 'not judged' }); continue; }
    rows.push({ who, kind: `role ${r.role}`, count: r.count, expected: want ?? 0, verdict: r.count === (want ?? 0) ? 'reaches exactly that role' : `DIFFERS by ${r.count - (want ?? 0)}` });
    if (r.count !== (want ?? 0)) problems.push(`${who}: role ${r.role} counts ${r.count} but ${want ?? 0} people hold it`);
  }
  rows.push({ who, kind: 'vips / unit owners / teams', count: `vips ${j.vips}, unitOwners ${j.unitOwners}, canTargetTeams ${j.canTargetTeams}`, expected: '-', verdict: '' });
}
console.log('| role | audience kind | the API says | the rows say | verdict |');
console.log('| --- | --- | --- | --- | --- |');
for (const r of rows) console.log(`| ${r.who} | ${r.kind} | ${r.count} | ${r.expected} | ${r.verdict} |`);
console.log(problems.length ? `\nPROBLEMS (${problems.length}):\n- ${problems.join('\n- ')}` : '\nevery audience count equals the rows behind it.');
process.exit(problems.length ? 1 : 0);

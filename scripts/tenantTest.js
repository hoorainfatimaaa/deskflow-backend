const BASE = process.env.BASE_URL || 'http://localhost:3000/api/v1';

async function call(method, path, token, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* 204 has no body */ }
  return { status: res.status, json };
}

let passed = 0;
let failed = 0;
function check(name, actual, expected) {
  const ok = actual === expected;
  ok ? passed++ : failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (expected ${expected}, got ${actual})`);
}

async function login(email) {
  const r = await call('POST', '/auth/login', null, { email, password: 'Password123' });
  if (r.status !== 200) throw new Error(`login failed for ${email}: ${r.status}`);
  return r.json.accessToken;
}

async function main() {
  const acme = await login('admin@acme.com');
  const globex = await login('admin@globex.com');

  const tickets = await call('GET', '/tickets', acme);
  const acmeTicket = tickets.json.data[0];
  const users = await call('GET', '/users', acme);
  const acmeUserId = users.json.data[0].id;
  const acmeTenantId = (await call('GET', '/tenants/me', acme)).json.tenant.id;

  console.log(`\nAcme ticket: ${acmeTicket.id}\nAcme user:   ${acmeUserId}\nAttacker:    Globex admin\n`);

  // READ / UPDATE / DELETE tickets
  check('Globex READ   acme ticket', (await call('GET', `/tickets/${acmeTicket.id}`, globex)).status, 404);
  check('Globex UPDATE acme ticket', (await call('PATCH', `/tickets/${acmeTicket.id}`, globex, { title: 'hacked title' })).status, 404);
  check('Globex STATUS acme ticket', (await call('PATCH', `/tickets/${acmeTicket.id}/status`, globex, { status: 'in_progress' })).status, 404);
  check('Globex DELETE acme ticket', (await call('DELETE', `/tickets/${acmeTicket.id}`, globex)).status, 404);

  // comments
  check('Globex READ   acme comments', (await call('GET', `/tickets/${acmeTicket.id}/comments`, globex)).status, 404);
  check('Globex ADD    acme comment', (await call('POST', `/tickets/${acmeTicket.id}/comments`, globex, { body: 'intruder' })).status, 404);

  // users
  check('Globex READ   acme user', (await call('GET', `/users/${acmeUserId}`, globex)).status, 404);
  check('Globex UPDATE acme user', (await call('PATCH', `/users/${acmeUserId}`, globex, { name: 'hacked' })).status, 404);
  check('Globex DELETE acme user', (await call('DELETE', `/users/${acmeUserId}`, globex)).status, 404);

  // list endpoints never leak
  const globexList = await call('GET', '/tickets?limit=100', globex);
  const leaked = globexList.json.data.some((t) => t.id === acmeTicket.id);
  check('Globex ticket LIST contains no acme ticket', leaked, false);

  // tenantId in the body is ignored: it must come from the token
  const spoof = await call('POST', '/tickets', globex, {
    title: 'Spoof attempt', description: 'body carries acme tenantId', tenantId: acmeTenantId,
  });
  check('Create with spoofed tenantId in body', spoof.status, 201);
  check('Acme cannot see the spoofed ticket', (await call('GET', `/tickets/${spoof.json.ticket.id}`, acme)).status, 404);
  await call('DELETE', `/tickets/${spoof.json.ticket.id}`, globex); // cleanup

  // the Acme ticket is untouched
  const after = await call('GET', `/tickets/${acmeTicket.id}`, acme);
  check('Acme ticket title unchanged', after.json.ticket.title === acmeTicket.title, true);

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((err) => { console.error(err.message); process.exitCode = 1; });
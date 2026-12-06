const fs = require('fs');
const path = require('path');

const json = (o) => JSON.stringify(o, null, 2);
const saveToken = (variable, refreshVar) => [
  'const r = pm.response.json();',
  `pm.collectionVariables.set('${variable}', r.accessToken);`,
  refreshVar ? `pm.collectionVariables.set('${refreshVar}', r.refreshToken);` : '',
  `pm.test('status is 200', () => pm.response.to.have.status(200));`,
].filter(Boolean);

function req(name, method, urlPath, { token, body, test, expect } = {}) {
  const [p, query] = urlPath.split('?');
  const exec = [...(test || [])];
  if (expect) exec.push(`pm.test('status is ${expect}', () => pm.response.to.have.status(${expect}));`);
  return {
    name,
    event: exec.length ? [{ listen: 'test', script: { type: 'text/javascript', exec } }] : [],
    request: {
      method,
      header: [
        { key: 'Content-Type', value: 'application/json' },
        ...(token ? [{ key: 'Authorization', value: `Bearer {{${token}}}` }] : []),
      ],
      body: body ? { mode: 'raw', raw: json(body), options: { raw: { language: 'json' } } } : undefined,
      url: {
        raw: `{{baseUrl}}${urlPath}`,
        host: ['{{baseUrl}}'],
        path: p.split('/').filter(Boolean),
        query: query ? query.split('&').map((kv) => ({ key: kv.split('=')[0], value: kv.split('=')[1] })) : undefined,
      },
    },
  };
}

const folder = (name, item) => ({ name, item });
const V1 = '/api/v1';
const pw = 'Password123';

const collection = {
  info: {
    name: 'DeskFlow',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    description: 'Run the folders in order after `npm run seed`.',
  },
  variable: [{ key: 'baseUrl', value: 'http://localhost:3000' }],
  item: [
    folder('0 Health', [
      req('Live', 'GET', '/health/live', { expect: 200 }),
      req('Ready', 'GET', '/health/ready', { expect: 200 }),
      req('Unknown route (error format)', 'GET', '/nope', { expect: 404 }),
    ]),
    folder('1 Auth', [
      req('Register company', 'POST', `${V1}/auth/register`, {
        body: { companyName: 'Initech', name: 'Ivy Admin', email: `ivy${Date.now()}@initech.com`, password: pw },
        expect: 201,
      }),
      req('Login admin (acme)', 'POST', `${V1}/auth/login`, { body: { email: 'admin@acme.com', password: pw }, test: saveToken('adminToken', 'adminRefresh') }),
      req('Login agent (acme)', 'POST', `${V1}/auth/login`, { body: { email: 'agent1@acme.com', password: pw }, test: saveToken('agentToken') }),
      req('Login customer 1 (acme)', 'POST', `${V1}/auth/login`, { body: { email: 'cust1@acme.com', password: pw }, test: saveToken('cust1Token') }),
      req('Login customer 2 (acme)', 'POST', `${V1}/auth/login`, { body: { email: 'cust2@acme.com', password: pw }, test: saveToken('cust2Token') }),
      req('Login admin (globex)', 'POST', `${V1}/auth/login`, { body: { email: 'admin@globex.com', password: pw }, test: saveToken('globexToken') }),
      req('Me', 'GET', `${V1}/auth/me`, { token: 'adminToken', expect: 200 }),
      req('Refresh token (rotates)', 'POST', `${V1}/auth/refresh`, {
        body: { refreshToken: '{{adminRefresh}}' },
        test: saveToken('adminToken', 'adminRefresh'),
      }),
      req('Logout (invalidates refresh token)', 'POST', `${V1}/auth/logout`, { body: { refreshToken: '{{adminRefresh}}' }, expect: 204 }),
      req('Refresh after logout (401)', 'POST', `${V1}/auth/refresh`, { body: { refreshToken: '{{adminRefresh}}' }, expect: 401 }),
      req('Login validation error (400)', 'POST', `${V1}/auth/login`, { body: { email: 'bad', password: '' }, expect: 400 }),
    ]),
    folder('2 Users and tenant (RBAC)', [
      req('Admin lists users', 'GET', `${V1}/users`, { token: 'adminToken', expect: 200 }),
      req('Customer lists users (403)', 'GET', `${V1}/users`, { token: 'cust1Token', expect: 403 }),
      req('Admin creates agent', 'POST', `${V1}/users`, {
        token: 'adminToken',
        body: { name: 'New Agent', email: `agent${Date.now()}@acme.com`, password: pw, role: 'agent' },
        expect: 201,
      }),
      req('My tenant', 'GET', `${V1}/tenants/me`, { token: 'adminToken', expect: 200 }),
    ]),
    folder('3 Tickets', [
      req('Customer creates ticket', 'POST', `${V1}/tickets`, {
        token: 'cust1Token',
        body: { title: 'Postman demo ticket', description: 'Created from the collection', priority: 'high' },
        test: ["pm.collectionVariables.set('ticketId', pm.response.json().ticket.id);"],
        expect: 201,
      }),
      req('Validation error (400)', 'POST', `${V1}/tickets`, { token: 'cust1Token', body: { title: 'x' }, expect: 400 }),
      req('Customer lists own tickets', 'GET', `${V1}/tickets`, { token: 'cust1Token', expect: 200 }),
      req('Other customer opens it (404)', 'GET', `${V1}/tickets/{{ticketId}}`, { token: 'cust2Token', expect: 404 }),
      req('Agent lists tickets (MISS then HIT)', 'GET', `${V1}/tickets`, { token: 'agentToken', expect: 200 }),
      req('Filter + paginate', 'GET', `${V1}/tickets?status=open&priority=high&page=1&limit=2`, { token: 'agentToken', expect: 200 }),
      req('Customer changes status (403)', 'PATCH', `${V1}/tickets/{{ticketId}}/status`, { token: 'cust1Token', body: { status: 'in_progress' }, expect: 403 }),
      req('Agent: open -> in_progress', 'PATCH', `${V1}/tickets/{{ticketId}}/status`, { token: 'agentToken', body: { status: 'in_progress' }, expect: 200 }),
      req('Agent: in_progress -> closed (409)', 'PATCH', `${V1}/tickets/{{ticketId}}/status`, { token: 'agentToken', body: { status: 'closed' }, expect: 409 }),
      req('Agent adds comment', 'POST', `${V1}/tickets/{{ticketId}}/comments`, { token: 'agentToken', body: { body: 'Looking into it' }, expect: 201 }),
      req('List comments', 'GET', `${V1}/tickets/{{ticketId}}/comments`, { token: 'agentToken', expect: 200 }),
      req('Stats (MISS then HIT)', 'GET', `${V1}/stats`, { token: 'agentToken', expect: 200 }),
    ]),
    folder('4 Tenant isolation', [
      req('Globex opens Acme ticket (404)', 'GET', `${V1}/tickets/{{ticketId}}`, { token: 'globexToken', expect: 404 }),
      req('Globex updates Acme ticket (404)', 'PATCH', `${V1}/tickets/{{ticketId}}`, { token: 'globexToken', body: { title: 'hacked' }, expect: 404 }),
      req('Globex deletes Acme ticket (404)', 'DELETE', `${V1}/tickets/{{ticketId}}`, { token: 'globexToken', expect: 404 }),
    ]),
    folder('5 Audit', [
      req('Admin reads audit log', 'GET', `${V1}/audit?page=1&limit=10`, { token: 'adminToken', expect: 200 }),
      req('Agent reads audit log (403)', 'GET', `${V1}/audit`, { token: 'agentToken', expect: 403 }),
    ]),
  ],
};

const out = path.join(__dirname, '..', 'docs', 'DeskFlow.postman_collection.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, json(collection));
console.log('Wrote ' + out);
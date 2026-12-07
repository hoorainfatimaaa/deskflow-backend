const fs = require('fs');
const path = require('path');

const V1 = '/api/v1';
const PW = 'Password123';
const json = (o) => JSON.stringify(o, null, 2);

// ---------- helpers that keep the assertions short ----------
const J = 'const j = pm.response.json();';
const status = (code) => `pm.test('status is ${code}', () => pm.response.to.have.status(${code}));`;
const check = (name, body) => `pm.test(${JSON.stringify(name)}, () => { ${body} });`;
const setVar = (key, expr) => `pm.collectionVariables.set('${key}', ${expr});`;
const getVar = (key) => `pm.collectionVariables.get('${key}')`;
const withJson = (...parts) => [J, ...parts];
const errorFormat = (code) =>
  check(
    `standard error format, code ${code}`,
    `pm.expect(j.error.code).to.eql('${code}'); pm.expect(j.error.message).to.be.a('string'); pm.expect(j.error).to.have.property('correlationId');`
  );

function req(name, method, urlPath, { token, body, pre = [], tests = [] } = {}) {
  const [p, query] = urlPath.split('?');
  const event = [];
  if (pre.length) event.push({ listen: 'prerequest', script: { type: 'text/javascript', exec: pre } });
  if (tests.length) event.push({ listen: 'test', script: { type: 'text/javascript', exec: tests } });
  return {
    name,
    event,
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
        query: query
          ? query.split('&').map((kv) => {
              const [key, value] = kv.split('=');
              return { key, value };
            })
          : undefined,
      },
    },
  };
}

const folder = (name, item) => ({ name, item });

const login = (name, email, tokenVar, role) =>
  req(name, 'POST', `${V1}/auth/login`, {
    body: { email, password: PW },
    tests: withJson(
      status(200),
      check(
        'returns both tokens and never the password hash',
        "pm.expect(j.accessToken).to.be.a('string'); pm.expect(j.refreshToken).to.be.a('string'); pm.expect(j.user).to.not.have.property('passwordHash');"
      ),
      check(`role is ${role}`, `pm.expect(j.user.role).to.eql('${role}');`),
      setVar(tokenVar, 'j.accessToken')
    ),
  });

const patchStatus = (name, token, newStatus, expected, extra = []) =>
  req(name, 'PATCH', `${V1}/tickets/{{ticketId}}`, {
    token,
    body: { status: newStatus },
    tests: withJson(status(expected), ...extra),
  });

// ---------- the collection ----------
const collection = {
  info: {
    name: 'DeskFlow API contract (Newman)',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    description: 'Run after `npm run seed` with the API running. Command: npm run newman',
  },
  variable: [{ key: 'baseUrl', value: 'http://localhost:3000' }],
  item: [
    folder('0 Public endpoints and error format', [
      req('Live', 'GET', '/health/live', {
        tests: withJson(status(200), check('process is alive', "pm.expect(j.status).to.eql('ok');")),
      }),
      req('Ready', 'GET', '/health/ready', {
        tests: withJson(
          status(200),
          check(
            'reports every dependency',
            "pm.expect(['ok', 'degraded']).to.include(j.status); pm.expect(j.checks).to.have.all.keys('mongodb', 'redis', 'kafka');"
          )
        ),
      }),
      req('Plans (public, no token)', 'GET', `${V1}/plans`, {
        tests: withJson(
          status(200),
          check('three plans in order', "pm.expect(j.plans.map((p) => p.name)).to.eql(['Free', 'Pro', 'Enterprise']);"),
          check(
            'every plan has a price and features',
            "j.plans.forEach((p) => { pm.expect(p.priceMonthly).to.be.a('number'); pm.expect(p.features).to.be.an('array').that.is.not.empty; });"
          )
        ),
      }),
      req('Unknown route', 'GET', '/nope', {
        tests: withJson(
          status(404),
          errorFormat('NOT_FOUND'),
          check('correlation id header is returned', "pm.expect(pm.response.headers.has('X-Correlation-Id')).to.be.true;")
        ),
      }),
      req('Tickets without a token', 'GET', `${V1}/tickets`, { tests: withJson(status(401), errorFormat('UNAUTHORIZED')) }),
    ]),

    folder('1 Auth', [
      req('Register a company', 'POST', `${V1}/auth/register`, {
        pre: [setVar('ivyEmail', "'ivy' + Date.now() + '@initech.com'")],
        body: { companyName: 'Initech', name: 'Ivy Admin', email: '{{ivyEmail}}', password: PW },
        tests: withJson(
          status(201),
          check(
            'creates the tenant and its first admin',
            "pm.expect(j.tenant.name).to.eql('Initech'); pm.expect(j.user.role).to.eql('admin'); pm.expect(j.user).to.not.have.property('passwordHash'); pm.expect(j.accessToken).to.be.a('string');"
          ),
          setVar('ivyAccess', 'j.accessToken'),
          setVar('ivyRefresh', 'j.refreshToken')
        ),
      }),
      req('Register with the same email', 'POST', `${V1}/auth/register`, {
        body: { companyName: 'Initech', name: 'Ivy Admin', email: '{{ivyEmail}}', password: PW },
        tests: withJson(status(409), errorFormat('CONFLICT')),
      }),
      req('Register with invalid input', 'POST', `${V1}/auth/register`, {
        body: { companyName: 'x', name: '', email: 'bad', password: '123' },
        tests: withJson(
          status(400),
          errorFormat('VALIDATION_ERROR'),
          check(
            'lists every invalid field',
            "pm.expect(j.error.details).to.be.an('array').that.is.not.empty; j.error.details.forEach((d) => { pm.expect(d.path).to.be.a('string'); pm.expect(d.message).to.be.a('string'); });"
          )
        ),
      }),
      login('Login admin (Acme)', 'admin@acme.com', 'adminToken', 'admin'),
      login('Login agent (Acme)', 'agent1@acme.com', 'agentToken', 'agent'),
      login('Login customer 1 (Acme)', 'cust1@acme.com', 'cust1Token', 'customer'),
      login('Login customer 2 (Acme)', 'cust2@acme.com', 'cust2Token', 'customer'),
      login('Login admin (Globex)', 'admin@globex.com', 'globexToken', 'admin'),
      req('Login with a wrong password', 'POST', `${V1}/auth/login`, {
        body: { email: 'agent2@acme.com', password: 'WrongPassword1' },
        tests: withJson(status(401), errorFormat('UNAUTHORIZED')),
      }),
      req('Me', 'GET', `${V1}/auth/me`, {
        token: 'adminToken',
        tests: withJson(status(200), check('returns the signed-in user', "pm.expect(j.user.email).to.eql('admin@acme.com'); pm.expect(j.user.role).to.eql('admin');")),
      }),
      req('Refresh rotates the token', 'POST', `${V1}/auth/refresh`, {
        pre: [setVar('ivyRefreshOld', getVar('ivyRefresh'))],
        body: { refreshToken: '{{ivyRefresh}}' },
        tests: withJson(
          status(200),
          check('issues a new pair', `pm.expect(j.accessToken).to.be.a('string'); pm.expect(j.refreshToken).to.not.eql(${getVar('ivyRefreshOld')});`),
          setVar('ivyRefresh', 'j.refreshToken')
        ),
      }),
      req('Reusing the old refresh token is rejected', 'POST', `${V1}/auth/refresh`, {
        body: { refreshToken: '{{ivyRefreshOld}}' },
        tests: withJson(status(401), errorFormat('UNAUTHORIZED'), check('reuse is detected', "pm.expect(j.error.message).to.include('reuse');")),
      }),
      req('Login again', 'POST', `${V1}/auth/login`, {
        body: { email: '{{ivyEmail}}', password: PW },
        tests: withJson(status(200), setVar('ivyRefresh', 'j.refreshToken')),
      }),
      req('Logout', 'POST', `${V1}/auth/logout`, {
        body: { refreshToken: '{{ivyRefresh}}' },
        tests: [status(204)],
      }),
      req('Refresh after logout', 'POST', `${V1}/auth/refresh`, {
        body: { refreshToken: '{{ivyRefresh}}' },
        tests: withJson(status(401), errorFormat('UNAUTHORIZED')),
      }),
    ]),

    folder('2 Tickets, comments, filters', [
      req('Customer creates a ticket', 'POST', `${V1}/tickets`, {
        token: 'cust1Token',
        pre: [setVar('ticketTitle', "'Newman ticket ' + Date.now()")],
        body: { title: '{{ticketTitle}}', description: 'Created by the Newman contract run', priority: 'high' },
        tests: withJson(
          status(201),
          check('starts as an open ticket', "pm.expect(j.ticket.status).to.eql('open'); pm.expect(j.ticket.priority).to.eql('high'); pm.expect(j.ticket.number).to.be.a('number');"),
          setVar('ticketId', 'j.ticket.id')
        ),
      }),
      req('Create ticket with invalid input', 'POST', `${V1}/tickets`, {
        token: 'cust1Token',
        body: { title: 'x' },
        tests: withJson(status(400), errorFormat('VALIDATION_ERROR'), check('has details', "pm.expect(j.error.details).to.be.an('array').that.is.not.empty;")),
      }),
      req('Customer lists own tickets', 'GET', `${V1}/tickets`, {
        token: 'cust1Token',
        tests: withJson(
          status(200),
          check('is paginated', "pm.expect(j.meta).to.include.keys('page', 'limit', 'total', 'totalPages');"),
          check('contains only tickets of this customer', "pm.expect(j.data.every((t) => t.createdBy.email === 'cust1@acme.com')).to.be.true;"),
          check('contains the new ticket', `pm.expect(j.data.some((t) => t.id === ${getVar('ticketId')})).to.be.true;`)
        ),
      }),
      req('Other customer lists tickets', 'GET', `${V1}/tickets`, {
        token: 'cust2Token',
        tests: withJson(
          status(200),
          check('does not see the ticket of customer 1', `pm.expect(j.data.some((t) => t.id === ${getVar('ticketId')})).to.be.false;`)
        ),
      }),
      req('Other customer opens the ticket (ownership)', 'GET', `${V1}/tickets/{{ticketId}}`, {
        token: 'cust2Token',
        tests: withJson(status(404), errorFormat('NOT_FOUND')),
      }),
      req('Owner opens the ticket', 'GET', `${V1}/tickets/{{ticketId}}`, {
        token: 'cust1Token',
        tests: withJson(status(200), check('returns the ticket', `pm.expect(j.ticket.id).to.eql(${getVar('ticketId')});`)),
      }),
      patchStatus('Customer cannot change the status', 'cust1Token', 'in_progress', 403, [errorFormat('FORBIDDEN')]),
      patchStatus('Invalid transition open to closed', 'agentToken', 'closed', 409, [errorFormat('CONFLICT')]),
      patchStatus('Valid transition to in_progress', 'agentToken', 'in_progress', 200, [
        check('status changed', "pm.expect(j.ticket.status).to.eql('in_progress');"),
      ]),
      patchStatus('Valid transition to resolved', 'agentToken', 'resolved', 200, [
        check('status changed', "pm.expect(j.ticket.status).to.eql('resolved');"),
      ]),
      req('Agent adds a comment', 'POST', `${V1}/tickets/{{ticketId}}/comments`, {
        token: 'agentToken',
        body: { body: 'We are looking into it.' },
        tests: withJson(status(201), check('returns the comment', "pm.expect(j.comment.body).to.eql('We are looking into it.');")),
      }),
      req('Customer adds a comment', 'POST', `${V1}/tickets/{{ticketId}}/comments`, {
        token: 'cust1Token',
        body: { body: 'Thank you.' },
        tests: withJson(status(201)),
      }),
      req('Empty comment is rejected', 'POST', `${V1}/tickets/{{ticketId}}/comments`, {
        token: 'cust1Token',
        body: { body: '' },
        tests: withJson(status(400), errorFormat('VALIDATION_ERROR')),
      }),
      req('List comments', 'GET', `${V1}/tickets/{{ticketId}}/comments`, {
        token: 'agentToken',
        tests: withJson(status(200), check('has both comments', "pm.expect(j.data.length).to.eql(2);")),
      }),
      req('Filter by status and priority', 'GET', `${V1}/tickets?status=resolved&priority=high&page=1&limit=5`, {
        token: 'agentToken',
        tests: withJson(
          status(200),
          check('every ticket matches the filters', "pm.expect(j.data.length).to.be.above(0); pm.expect(j.data.every((t) => t.status === 'resolved' && t.priority === 'high')).to.be.true; pm.expect(j.meta.limit).to.eql(5);"),
          check('includes the cache header', "pm.expect(pm.response.headers.get('X-Cache')).to.be.oneOf(['HIT', 'MISS']);")
        ),
      }),
      req('Search by text', 'GET', `${V1}/tickets?search=Newman&limit=50`, {
        token: 'agentToken',
        tests: withJson(
          status(200),
          check('every result contains the search text', "pm.expect(j.data.length).to.be.above(0); pm.expect(j.data.every((t) => (t.title + ' ' + t.description).toLowerCase().includes('newman'))).to.be.true;")
        ),
      }),
      req('Pagination', 'GET', `${V1}/tickets?page=1&limit=2`, {
        token: 'agentToken',
        tests: withJson(status(200), check('page size is respected', "pm.expect(j.data.length).to.be.at.most(2); pm.expect(j.meta.limit).to.eql(2);")),
      }),
      req('Stats for an agent', 'GET', `${V1}/stats`, {
        token: 'agentToken',
        tests: withJson(
          status(200),
          check(
            'counts per status add up',
            "const s = j.stats; ['open', 'in_progress', 'resolved', 'closed', 'total'].forEach((k) => pm.expect(s[k]).to.be.a('number')); pm.expect(s.total).to.eql(s.open + s.in_progress + s.resolved + s.closed);"
          ),
          setVar('agentStatsTotal', 'j.stats.total')
        ),
      }),
      req('Stats for a customer', 'GET', `${V1}/stats`, {
        token: 'cust1Token',
        tests: withJson(
          status(200),
          check('a customer counts only own tickets', `pm.expect(j.stats.total).to.be.at.most(Number(${getVar('agentStatsTotal')}));`)
        ),
      }),
    ]),

    folder('3 Users and roles', [
      req('Admin lists users', 'GET', `${V1}/users?limit=50`, {
        token: 'adminToken',
        tests: withJson(
          status(200),
          check('is paginated', "pm.expect(j.data).to.be.an('array'); pm.expect(j.meta).to.include.keys('page', 'limit', 'total', 'totalPages');"),
          check('only users of this company', "pm.expect(j.data.every((u) => u.email.endsWith('@acme.com'))).to.be.true;"),
          "const cust2 = j.data.find((u) => u.email === 'cust2@acme.com');",
          "if (cust2) { pm.collectionVariables.set('cust2Id', cust2.id); }"
        ),
      }),
      req('Customer cannot list users', 'GET', `${V1}/users`, { token: 'cust1Token', tests: withJson(status(403), errorFormat('FORBIDDEN')) }),
      req('Agent cannot list users', 'GET', `${V1}/users`, { token: 'agentToken', tests: withJson(status(403), errorFormat('FORBIDDEN')) }),
      req('Admin changes a role', 'PATCH', `${V1}/users/{{cust2Id}}/role`, {
        token: 'adminToken',
        body: { role: 'agent' },
        tests: withJson(status(200), check('role changed', "pm.expect(j.user.role).to.eql('agent');")),
      }),
      req('Admin restores the role', 'PATCH', `${V1}/users/{{cust2Id}}/role`, {
        token: 'adminToken',
        body: { role: 'customer' },
        tests: withJson(status(200), check('role restored', "pm.expect(j.user.role).to.eql('customer');")),
      }),
      req('Invalid role value', 'PATCH', `${V1}/users/{{cust2Id}}/role`, {
        token: 'adminToken',
        body: { role: 'boss' },
        tests: withJson(status(400), errorFormat('VALIDATION_ERROR')),
      }),
      req('Agent cannot change roles', 'PATCH', `${V1}/users/{{cust2Id}}/role`, {
        token: 'agentToken',
        body: { role: 'admin' },
        tests: withJson(status(403), errorFormat('FORBIDDEN')),
      }),
      req('Tenant info', 'GET', `${V1}/tenants/me`, {
        token: 'adminToken',
        tests: withJson(status(200), check('returns the own tenant', "pm.expect(j.tenant.name).to.eql('Acme');")),
      }),
    ]),

    folder('4 Tenant isolation', [
      req('Globex opens an Acme ticket', 'GET', `${V1}/tickets/{{ticketId}}`, { token: 'globexToken', tests: withJson(status(404), errorFormat('NOT_FOUND')) }),
      req('Globex updates an Acme ticket', 'PATCH', `${V1}/tickets/{{ticketId}}`, {
        token: 'globexToken',
        body: { title: 'hacked title' },
        tests: withJson(status(404), errorFormat('NOT_FOUND')),
      }),
      req('Globex comments on an Acme ticket', 'POST', `${V1}/tickets/{{ticketId}}/comments`, {
        token: 'globexToken',
        body: { body: 'intruder' },
        tests: withJson(status(404), errorFormat('NOT_FOUND')),
      }),
      req('Globex deletes an Acme ticket', 'DELETE', `${V1}/tickets/{{ticketId}}`, { token: 'globexToken', tests: withJson(status(404), errorFormat('NOT_FOUND')) }),
      req('Globex ticket list has no Acme ticket', 'GET', `${V1}/tickets?limit=100`, {
        token: 'globexToken',
        tests: withJson(status(200), check('no Acme ticket in the list', `pm.expect(j.data.some((t) => t.id === ${getVar('ticketId')})).to.be.false;`)),
      }),
      req('Globex user list has only Globex users', 'GET', `${V1}/users?limit=50`, {
        token: 'globexToken',
        tests: withJson(
          status(200),
          check('only Globex users', "pm.expect(j.data.length).to.be.above(0); pm.expect(j.data.every((u) => u.email.endsWith('@globex.com'))).to.be.true;")
        ),
      }),
    ]),

    folder('5 Audit', [
      req('Admin reads the audit log', 'GET', `${V1}/audit?page=1&limit=5`, {
        token: 'adminToken',
        tests: withJson(status(200), check('is paginated', "pm.expect(j.data).to.be.an('array'); pm.expect(j.meta.limit).to.eql(5);")),
      }),
      req('Agent cannot read the audit log', 'GET', `${V1}/audit`, { token: 'agentToken', tests: withJson(status(403), errorFormat('FORBIDDEN')) }),
    ]),

    folder('6 Clean up', [
      req('Admin deletes the test ticket', 'DELETE', `${V1}/tickets/{{ticketId}}`, { token: 'adminToken', tests: [status(204)] }),
      req('The ticket is gone', 'GET', `${V1}/tickets/{{ticketId}}`, { token: 'adminToken', tests: withJson(status(404), errorFormat('NOT_FOUND')) }),
    ]),
  ],
};

const out = path.join(__dirname, '..', 'docs', 'DeskFlow.contract.postman_collection.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, json(collection));
console.log('Wrote ' + out);
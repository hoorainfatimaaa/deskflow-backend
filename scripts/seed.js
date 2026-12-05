require('../src/config/env');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { connectMongo } = require('../src/config/db');
const { runWithTenant } = require('../src/utils/tenantContext');
const Tenant = require('../src/models/Tenant');
const User = require('../src/models/User');
const Ticket = require('../src/models/Ticket');
const Comment = require('../src/models/Comment');
const Counter = require('../src/models/Counter');
const RefreshToken = require('../src/models/RefreshToken');
const AuditLog = require('../src/models/AuditLog');
const ProcessedEvent = require('../src/models/ProcessedEvent');

const PASSWORD = 'Password123';

const COMPANIES = [
  { name: 'Acme', slug: 'acme', domain: 'acme.com' },
  { name: 'Globex', slug: 'globex', domain: 'globex.com' },
];

const TICKETS = [
  { title: 'Cannot log in', description: 'Password reset email never arrives', priority: 'high', status: 'open' },
  { title: 'Invoice is wrong', description: 'I was charged twice this month', priority: 'medium', status: 'in_progress' },
  { title: 'Feature request: dark mode', description: 'Please add a dark theme', priority: 'low', status: 'open' },
  { title: 'App crashes on export', description: 'Exporting a report closes the app', priority: 'high', status: 'resolved' },
  { title: 'Change my email address', description: 'I need to update my account email', priority: 'low', status: 'closed' },
];

async function wipe() {
  const opt = { skipTenant: true };
  await Promise.all([
    Comment.deleteMany({}).setOptions(opt),
    Ticket.deleteMany({}).setOptions(opt),
    Counter.deleteMany({}).setOptions(opt),
    User.deleteMany({}).setOptions(opt),
    RefreshToken.deleteMany({}).setOptions(opt),
    AuditLog.deleteMany({}).setOptions(opt),
    ProcessedEvent.deleteMany({}).setOptions(opt),
    Tenant.deleteMany({}),
  ]);
}

async function seedCompany(c, passwordHash) {
  const tenant = await Tenant.create({ name: c.name, slug: c.slug });

  await runWithTenant(tenant.id, async () => {
    const make = (name, email, role) =>
      User.create({ name, email: `${email}@${c.domain}`, passwordHash, role });

    const admin = await make(`${c.name} Admin`, 'admin', 'admin');
    const agents = [await make(`${c.name} Agent 1`, 'agent1', 'agent'), await make(`${c.name} Agent 2`, 'agent2', 'agent')];
    const customers = [await make(`${c.name} Customer 1`, 'cust1', 'customer'), await make(`${c.name} Customer 2`, 'cust2', 'customer')];

    for (let i = 0; i < TICKETS.length; i++) {
      const t = await Ticket.create({
        ...TICKETS[i],
        number: i + 1,
        createdBy: customers[i % 2].id,
        assignee: agents[i % 2].id,
      });
      await Comment.create({ ticketId: t.id, authorId: agents[i % 2].id, body: 'We are looking into this.' });
    }
    // next ticket created through the API gets number 6
    await Counter.updateOne({ key: 'ticket' }, { $set: { seq: TICKETS.length } }, { upsert: true });

    console.log(`${c.name}: admin=${admin.email}, agents=2, customers=2, tickets=${TICKETS.length}`);
  });
}

async function main() {
  await connectMongo();
  await wipe();
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  for (const c of COMPANIES) await seedCompany(c, passwordHash);

  console.log('\nSeed complete. All passwords: ' + PASSWORD);
  console.log('Logins: admin@acme.com, agent1@acme.com, agent2@acme.com, cust1@acme.com, cust2@acme.com');
  console.log('        admin@globex.com, agent1@globex.com, agent2@globex.com, cust1@globex.com, cust2@globex.com');
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
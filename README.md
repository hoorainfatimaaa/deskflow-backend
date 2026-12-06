# DeskFlow – Multi-Tenant Support-Ticket SaaS Backend

Node.js 22, Express 5, MongoDB, Redis 7, Kafka 3.9, Socket.IO 4.8.

## Run it (5 commands)

```bash
git clone https://github.com/<your-username>/deskflow-backend.git && cd deskflow-backend
cp .env.example .env && npm install
docker compose up -d
npm run seed
npm run start:all
```

`start:all` runs the API (port 3000) and the two consumers (`notification-service`, `audit-service`).
Wait about 20 seconds after `docker compose up` for Kafka to be ready.

## Seeded accounts (password `Password123`)

| Tenant | Admin | Agents | Customers |
|---|---|---|---|
| Acme | admin@acme.com | agent1@acme.com, agent2@acme.com | cust1@acme.com, cust2@acme.com |
| Globex | admin@globex.com | agent1@globex.com, agent2@globex.com | cust1@globex.com, cust2@globex.com |

## Useful commands

| Command | Purpose |
|---|---|
| `npm run dev` | API with auto-restart |
| `npm run notify` / `npm run audit` | run one consumer alone |
| `npm run test:tenant` | proves tenant A cannot touch tenant B (404s) |
| `npm run resend <eventId>` | re-send an event to prove idempotency |
| `npm run postman` | regenerate `docs/DeskFlow.postman_collection.json` |

## Demos

- Socket tester: http://localhost:3000/socket-test.html
- Health: `GET /health/live`, `GET /health/ready`
- Set `FAIL_NOTIFY=true` in `.env` and restart to send events to `ticket.events.dlq`.
- `docker stop deskflow-redis` shows the API still works, with `/health/ready` reporting `degraded`.

## Docs

- `docs/architecture.drawio` (+ PNG/PDF export)
- `docs/DeskFlow.postman_collection.json`
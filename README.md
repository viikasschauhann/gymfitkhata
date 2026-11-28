# GymFitKhata

GymFitKhata is a mobile-first gym membership and fee management application. It includes an Express API, a React admin interface, and PostgreSQL storage managed with Prisma.

## Requirements

- Node.js 20.19 or newer
- npm
- A dedicated Supabase PostgreSQL development project

## Local development

From the repository root:

```sh
npm install
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Set the development database connection and project reference in `server/.env`. Keep development and production Supabase projects separate. Set the client API URL in `client/.env` if it differs from `http://localhost:4000/api`. Never commit either `.env` file.

Generate Prisma Client, validate the schema, and apply migrations to the development database:

```sh
npm run db:generate
npm run db:validate
npm run db:migrate:dev
```

To create the fictional local development admin and member/payment examples, configure the development-only seed settings described in `server/.env.example`, then run:

```sh
npm run db:seed:dev
```

Start the frontend and API together:

```sh
npm run dev
```

The client is available at `http://localhost:5173`; the API runs at `http://localhost:4000`. The API checks PostgreSQL connectivity before it starts listening. The frontend health indicator calls `GET /api/health`.

## Useful commands

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run db:studio
```

Use Prisma Studio only against the intended development database. Do not run development seeds or development migrations against production. For an already-created production schema, apply reviewed migrations with `npm run db:migrate:deploy` after setting the production database environment variables in the deployment platform.

## Branding

Update `client/src/config/branding.ts` to change the client wordmark, page title, and description. The browser's initial HTML title/description are in `client/index.html`; the backend's log and email display name is in `server/src/config/branding.ts`. The `gymtrack.sid` session cookie name remains a stable technical identifier to avoid invalidating existing sessions.

## Billing rules

The authoritative membership, payment, security, and API implementation rules are documented in [AGENTS.md](./AGENTS.md). In short, the available plans are ₹700 monthly with partial payments allowed and ₹2,000 for a fully paid three-month term. Outstanding earlier dues must be cleared before a new term starts. Existing billing periods, payments, and audit history must be preserved.

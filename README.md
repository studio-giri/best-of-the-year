# Best Of The Year

Bun monorepo (Turborepo): `apps/backend` (Effect + Drizzle), `apps/frontend` (React + TanStack Start), `packages/shared` (shared schemas & API specs), `packages/emails` (react-email templates).

## Setup

```bash
bun install
cp .env.example .env       # root: read by docker compose (POSTGRES_*)
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env
bun db:up                  # start PostgreSQL (Docker)
bun db:migration:run       # apply migrations
bun db:seed                # seed data
```

## Dev

```bash
bun dev                    # all apps in parallel
```

The DB container does not auto-start (`restart: "no"`): after a reboot or a `bun db:down`, run `bun db:up` before `bun dev`.

## Email

`bun db:up` also starts [Mailpit](https://mailpit.axllent.org/), the local SMTP sink the backend sends through in development. No mail leaves the machine — open the captured messages at http://localhost:8025.

Email templates ([react-email](https://react.email/)) live in `packages/emails`. Preview them with live reload:

```bash
bun run --cwd packages/emails dev   # preview server at http://localhost:3006
```

## Request limits

Recovery emails and new lists are limited per email address and per IP address ([PRD 001](docs/prd/001-list-ownership-without-sign-up.prd.md#limits-on-recovery-emails-and-new-lists), [ADR 004](docs/adr/004-request-limits-in-postgres.md)). The values are in `apps/backend/src/limits/limits.ts`. A deployment sets, in the backend's environment:

| Variable | Required | What it does |
|---|---|---|
| `TRUSTED_PROXIES` | Behind a reverse proxy | Networks of the proxies, in CIDR notation, separated by commas without spaces (`10.0.0.0/8,fd00::/8`). |
| `OPERATOR_EMAIL` | Yes | Who is alerted when a day's recovery emails pass the threshold. |
| `RECOVERY_ALERT_THRESHOLD` | No, 200 | That threshold. Sending is never stopped. |

**Behind a proxy without `TRUSTED_PROXIES`, all visitors share the proxy's address and so a single limit**: after 20 recovery emails in an hour, nobody can recover a list. The proxy must append the client's address to `X-Forwarded-For`, and the listed networks must not include any that visitors connect from. To check a deployment, request a recovery email and look at `limit_slots`: in the `recovery_emails_per_network` row, `subject` must be your own public address (for IPv6, its /64 block).

## Checks

```bash
bun check                  # lint/format (Biome)
bun fix                    # lint/format + auto-fix
bun typecheck              # type-check all packages
bun test:unit              # unit tests
bun test:e2e               # e2e tests
```

## Database

```bash
bun db:up                  # start PostgreSQL (detached, waits until healthy)
bun db:down                # stop
bun db:logs                # tail logs
bun db:migration:generate  # generate Drizzle migration
bun db:migration:run       # apply migrations
bun db:seed                # seed
bun db:truncate            # truncate all tables (asks confirmation)
```

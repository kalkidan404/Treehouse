# Treehouse Architecture

Status: owner-approved architecture, recorded November 16, 2026. This document describes the established direction; it does not reopen architecture choices or resolve SEO/link-preview or email-verification policy.

The accepted architecture decision is detailed in [ADR 0001](docs/adr/0001-architecture.md).

## System boundaries

```text
React client ── HTTPS / JSON ──> Express + TypeScript API ── Prisma ──> PostgreSQL on Supabase
      └──────── Socket.IO ─────> Express + TypeScript API
                                      └── API-only storage access ──> Supabase Storage
```

- The browser calls the API and Socket.IO; it does not connect directly to PostgreSQL or use Supabase Auth, RLS, or Supabase Realtime.
- Express owns request validation, business rules, authorization, and serialization. Prisma is the only migration source of truth.
- Socket.IO provides realtime messaging and notifications. Supabase hosts PostgreSQL and Storage; it is not the application authorization or realtime layer.

## Authentication and authorization

- Authentication uses custom JWT access tokens and rotating refresh tokens. The API verifies access-token signatures and expiry, then loads the user and checks account status.
- Protected API operations authorize the current user in Express middleware and service/policy functions. Reads are scoped to the viewer; client-side visibility is never treated as authorization.
- Database constraints enforce invariants that must hold under concurrency, such as uniqueness, valid club visibility/policy combinations, and one club conversation. They complement API authorization and do not replace it.
- Socket.IO authenticates the connection using the access token. A conversation subscription checks active membership on the server; leaving or removal revokes room access. Missed messages are recovered through the paginated history API.
- Tests exercise authorization through API/service boundaries for anonymous users, owners, members, non-members, former members, and administrators as applicable. RLS is not used or tested.

## Data and migrations

- PostgreSQL is hosted by Supabase. `server/prisma/schema.prisma` defines the relational model; `server/prisma/migrations/` is the authoritative migration history.
- Prisma-generated migrations may include reviewed PostgreSQL SQL for partial unique indexes and check constraints that Prisma Schema Language cannot express.
- Applied migrations are immutable. Changes to shared data require a new migration and owner review before destructive changes are applied.
- Migration and database tests use a separate local PostgreSQL database via `TEST_DATABASE_URL`. The test harness must reject non-loopback database hosts by default and must not silently fall back to `DATABASE_URL`.
- No browser-facing database credentials or direct database access are permitted.

## Storage and images

- The API is the only application client of Supabase Storage. Its service key is server-only.
- The API enforces upload limits, detects JPEG/PNG/WebP from bytes, re-encodes images to WebP, strips metadata, and writes to the appropriate public or private bucket.
- Private-club cover URLs are issued only after API authorization. Local development may use the existing local storage driver.

## Secrets and environments

- Server-only values, including database URLs, `JWT_ACCESS_SECRET`, storage service credentials, and email transport credentials, remain in the API environment and are never exposed through `VITE_` variables or client bundles.
- `.env.example` contains placeholders only. Development and staging credentials are configured outside source control. Production credentials remain owner-managed.
- Database tests and migrations are local-only by default. This task does not connect to or alter any database.
- Agents use local or explicitly authorized development/staging environments only. Destructive migrations require owner review before use on a shared environment.

## Repository path mapping

- `<web>`: `client/`
- `<server>`: `server/`
- `<db>`: Prisma schema, migrations, and seed data under `server/prisma/`; database-backed services and tests are under `server/src/` and `server/tests/`.

## Deliberate omissions

- Supabase Auth, RLS, Supabase Realtime, browser-to-database access, and a second migration system.
- A separate books catalog in the MVP.
- SEO and link-preview behavior, which remains a separate unresolved product question under OD-02.
- Email-verification behavior, which remains a separate unresolved product question under OD-03.

## Reversal trigger

Reopen the architecture for owner review if three independently confirmed severe cross-account authorization incidents occur within a rolling 12-month period and investigation attributes them to a limitation of API-level authorization that remains after remediation. This is a review trigger, not an automatic architecture change.

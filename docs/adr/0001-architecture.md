# ADR 0001: Express API and Prisma on Supabase PostgreSQL

- **Status:** Accepted by the owner
- **Date:** November 16, 2026
- **Decision records:** OD-02 and OD-03 in `docs/decisions.md`

## Context

Treehouse needs transactional workflows spanning requests, friendships, club membership, conversations, and notifications. Authorization and realtime delivery must use the same server-side membership rules. The owner approved an Express + TypeScript API, Prisma, PostgreSQL hosted by Supabase, custom JWT access tokens and rotating refresh tokens, API-level authorization, and Socket.IO. Supabase Auth, RLS, and Supabase Realtime are explicitly excluded.

## Decision

- React clients communicate with the Express + TypeScript API over HTTPS.
- The API verifies custom JWT access tokens, checks account status, and applies authorization in middleware and service/policy functions.
- Prisma is the sole database schema and migration workflow for PostgreSQL on Supabase. Reviewed raw SQL may be included in Prisma migrations for database constraints Prisma cannot represent.
- Socket.IO runs with the API. Connections authenticate with the access token; conversation room subscriptions and event delivery require active server-verified membership. Revocation removes access, and message history is recovered through the existing paginated API.
- Supabase Storage is accessed only through the API. Upload validation and image processing occur server-side; storage credentials never reach the client.
- Database migration tests use a separate local PostgreSQL test database and must reject non-loopback hosts by default.

## Alternatives

Direct browser access to Supabase under RLS, Supabase Auth, Supabase Realtime, Edge Functions as the application backend, and a parallel Supabase SQL migration system are superseded by the owner's architecture approval and are not open alternatives.

## Consequences

- API services are the single application authorization boundary. Protected queries must be scoped to the acting user, and authorization tests exercise API/service behavior rather than RLS.
- PostgreSQL constraints enforce concurrency-sensitive invariants alongside API checks.
- Socket.IO room authorization and membership revocation must remain aligned with conversation services.
- Database credentials, JWT secrets, and the Supabase Storage service key remain server-only.
- The architecture adds API deployment and maintenance responsibilities but centralizes business rules and authorization.

## Repository paths

- `<web>`: `client/`
- `<server>`: `server/`
- `<db>`: `server/prisma/` for schema, migrations, and seed data; `server/src/` and `server/tests/` for database-backed services and tests.

## Reversal trigger

Reopen this decision for owner review after three independently confirmed severe cross-account authorization incidents within a rolling 12-month period are attributed to a limitation of API-level authorization that remains after remediation. The trigger requires review; it does not authorize an automatic architecture change.

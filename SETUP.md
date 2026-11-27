# Local Development Setup

## Prerequisites

- Node.js 20+
- PostgreSQL 15+ (local instance or Supabase dev project)

## First-time setup

### 1. Install dependencies

```bash
npm install
```

This installs packages for all workspaces (`server` and `client`) in one step.

### 2. Create your environment file

```bash
cp .env.example .env
```

Fill in the required variables in `.env`:

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | ✅ | Postgres connection string (pooled). Example: `postgresql://postgres:password@localhost:5432/treehouse?schema=public` |
| `DIRECT_URL` | ✅ | Same as `DATABASE_URL` for local dev. Used by Prisma for migrations. |
| `JWT_ACCESS_SECRET` | ✅ | Any string ≥ 32 random bytes. Generate with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `SUPABASE_URL` | ☐ | Only needed for real file storage. Leave as placeholder to use local disk storage. |
| `SUPABASE_SERVICE_ROLE_KEY` | ☐ | Only needed for Supabase Storage. Never expose in client code. |
| `EMAIL_TRANSPORT_URL` | ☐ | SMTP URL for password-reset emails. Omit to log reset links to the console instead. |
| `VITE_API_BASE_URL` | ✅ | Set to `http://localhost:4000/api/v1` for local dev. |
| `VITE_SOCKET_URL` | ✅ | Set to `http://localhost:4000` for local dev. |

All other variables have working defaults for local development.

### 3. Set up the database

```bash
cd server
npx prisma migrate dev --name init
npx prisma db seed
```

The seed creates all 26 canonical genres and an optional admin user (set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `.env` first).

For the raw database constraints (trigram indexes, partial unique indexes, check constraints), apply them once after the initial migration:

```bash
# Connect to your Postgres instance and run:
psql $DATABASE_URL -f prisma/raw-constraints.sql
```

### 4. Start development servers

In separate terminals:

```bash
# API server (port 4000)
npm run dev:server

# React client (port 5173)
npm run dev
```

The client proxies nothing — it calls the API at `VITE_API_BASE_URL` directly.

## Verify the setup

```bash
npm run verify
```

This runs `check:brand` and `check:secrets`. Both must pass before committing.

## Notes

- Uploaded files are stored under `server/uploads/` in local dev when no Supabase Storage is configured.
- Password-reset links are logged to the server console when `EMAIL_TRANSPORT_URL` is not set.
- The Prisma client is generated automatically with `npm install` via the `postinstall` hook — if you see `@prisma/client` import errors, run `npm run prisma:generate` from the `server/` directory.

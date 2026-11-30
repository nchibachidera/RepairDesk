# Backend scaffold

This is a TypeScript + Express + PostgreSQL backend scaffold matching the requested layout.

## Setup

1. Install Node.js (LTS) and PostgreSQL.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` and a strong `JWT_SECRET`.
3. Put your existing SQL schema in `db/migrations/001_init.sql`.
4. Install dependencies and start the development server:

```bash
npm install
npm run dev
```

The API health check is `GET /health`.

## Important before using in production

- `db/migrations/001_init.sql` is a placeholder because the original migration was not available to include.
- `db/seed.ts` and `src/utils/audit.ts` are deliberate implementation stubs. Complete them against the actual table/column names in your migration.
- Route files currently expose placeholder `501` responses. Add controllers, services, validators, and tests before relying on these endpoints.
- Do not commit `.env`. Use your hosting provider's environment-variable settings in production.
- Review CORS origins, database TLS settings, authentication claims, rate limiting, logging, and backups before deployment.

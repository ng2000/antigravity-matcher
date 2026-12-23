# Sutra Matrimony

A matrimonial service with three workspaces on one Next.js + Prisma + PostgreSQL app:

- **Members** (`/dashboard`): guided profile creation, matches ranked by their own preferences, interests, chat after a match, saved profiles, privacy controls, printable biodata.
- **Marriage bureaus** (`/bureau`): client profiles, a directory of members who opted in, client briefs that rank the directory, introductions, private follow-ups.
- **Administrators** (`/admin`): review queues for profiles and bureaus, reports, accounts, activity log.

[ARCHITECTURE.md](ARCHITECTURE.md) explains how it works. [PROJECT_STATUS.md](PROJECT_STATUS.md) has the release checklist.

## Run it locally

You need Node 20.9 or newer and a **local** PostgreSQL database.

1. Copy `.env.example` to `.env.local` and set `DATABASE_URL`, `DIRECT_URL`, `LOCAL_BLOB_DIR` and `DEMO_SEED_PASSWORD` (12+ characters).
2. The Prisma command line reads `.env`, not `.env.local`, so set the two database URLs in your shell as well.
3. Then:

```bash
npm install
npm run db:setup   # creates tables and demo data; refuses non-local databases
npm run dev
```

Demo accounts, all using `DEMO_SEED_PASSWORD`: `user@sutra.app`, `bureau@sutra.app`, `sharma.matrimony@sutra.app` (bureau awaiting review), `admin@sutra.app`.

## Checks

```bash
npm test           # matching, interest, age and privacy rules
npm run typecheck
npm run build
```

## Deploy

Pushing to `main` deploys to production on Vercel. Apply database migrations **before** pushing code that needs them. See the checklist in PROJECT_STATUS.md.

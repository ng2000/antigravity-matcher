# Sutra Matrimony

An Indian matrimonial service: one Next.js app with three portals, on PostgreSQL.

**Live site:** https://sutra-matchmaking-platform.vercel.app

| Portal | Address | For |
| --- | --- | --- |
| Public site | `/` | Everyone: landing page, sign-up, safety, privacy, terms, contact |
| Member | `/dashboard` | People looking for a partner, or a parent or relative doing it for them |
| Marriage bureau | `/bureau` | Bureaus that manage client profiles |
| Admin | `/admin` | Sutra staff: reviews, reports, accounts, support |

## Documentation

| Read this | To find out |
| --- | --- |
| [AGENTS.md](AGENTS.md) | **Start here to continue the work.** Safety rules, conventions, how to test and release |
| [USER_GUIDE.md](USER_GUIDE.md) | Every page and portal, and how to use each one |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the code works, API routes, tables, where to change what |
| [OPERATIONS.md](OPERATIONS.md) | Deploying, secrets and how to change them, migrations, rollback, troubleshooting |
| [PROJECT_STATUS.md](PROJECT_STATUS.md) | What is done, what is left, what the owner must do |
| [mobile/README.md](mobile/README.md) | Installing on a phone, and the Android wrapper |

## Run it locally

You need Node 20.9 or newer and a **local** PostgreSQL database. Never use the production one.

1. Copy `.env.example` to `.env` and set `DATABASE_URL`, `DIRECT_URL`, `LOCAL_BLOB_DIR` and `DEMO_SEED_PASSWORD` (12 or more characters). If a `.env` is already there, read the first safety rule in [AGENTS.md](AGENTS.md) before running anything.
2. Then:

```bash
npm install
npm run db:setup   # creates tables and demo data, replacing what is there; refuses a database that is not local
npm run dev        # http://localhost:3000
```

Local demo accounts, all with the password in `DEMO_SEED_PASSWORD`: `user@sutra.app`, `bureau@sutra.app`, `sharma.matrimony@sutra.app` (a bureau awaiting review), `admin@sutra.app`.

## Checks

```bash
npm run typecheck
npm test           # rules: matching, interests, privacy, birth details, sign-up, admin, notifications
npm run build
```

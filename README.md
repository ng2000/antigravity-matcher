# Sutra — Unified Matchmaking & Marriage Bureau Platform

One unified Next.js + Prisma + PostgreSQL platform serving three distinct portals:

1. **End-User Portal (`/dashboard`)** — Smart match feed with weighted compatibility scoring, search/filters, shortlist, send/accept/decline interests, mutual-match chat, partner preference editor, printable Biodata PDF, and privacy toggles (including opt-out from bureau discovery and photo blur).
2. **Marriage Bureau Dashboard (`/bureau`)** — High-speed searchable directory (by name, profile ID, city, religion, age, income), saved client preference presets with 1-click directory ranking, offline bureau-managed client profiles, introduction requests, private notes & match pipeline tracker, and bureau-branded Biodata PDF export.
3. **Admin Console (`/admin`)** — Platform KPIs, marriage bureau KYC approval queue, candidate verification & suspension moderation, report resolution queue, and full audit log history.

## Local Demo Accounts (Development Only)

The seed script creates these accounts for local testing only. Demo setup refuses to run in production or when `DATABASE_URL` points to a non-local database.

Set a local-only seed password before setup:

```powershell
$env:DEMO_SEED_PASSWORD = "choose-a-local-password-of-at-least-12-characters"
npm run db:setup
```

Use a local PostgreSQL database for `npm run db:setup`; never point it at the production Supabase database.

| Role | Email | Portal |
| :--- | :--- | :--- |
| End User | `user@sutra.app` | `/dashboard` |
| Marriage Bureau (Approved) | `bureau@sutra.app` | `/bureau` |
| Marriage Bureau (Pending) | `sharma.matrimony@sutra.app` | `/bureau` |
| Platform Admin | `admin@sutra.app` | `/admin` |

## Local Setup

```bash
npm install
npm run db:setup
npm run dev
```

Open `http://localhost:3000` in your browser.

## Deployment

Git pushes are currently skipped by Vercel's build-ignore setting; production deployments must be started manually.

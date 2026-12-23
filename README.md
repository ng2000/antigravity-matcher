# Sway — Dating & Connections

Swipe-led dating app built with Next.js, Prisma, and PostgreSQL:

1. **Dating Profile (`/dashboard`)** — Swipe left to pass or right to like, discover compatible profiles, save profiles, manage preferences, and chat after mutual interest.
2. **Matchmaker Portal (`/bureau`)** — Optional verified matchmaker tools for curated introductions and managed profiles.
3. **Admin Console (`/admin`)** — Profile verification, user support, report resolution, and audit history.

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
| Matchmaker (Approved) | `bureau@sutra.app` | `/bureau` |
| Matchmaker (Pending) | `sharma.matrimony@sutra.app` | `/bureau` |
| Platform Admin | `admin@sutra.app` | `/admin` |

## Local Setup

```bash
npm install
npm run db:setup
npm run dev
```

Open `http://localhost:3000` in your browser.

## Deployment

Pushes to the `main` branch trigger automatic production deployments through Vercel.

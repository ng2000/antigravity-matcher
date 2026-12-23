# Project status

Last updated 23 December 2026. Version 2 is on branch `sutra-v2` and is not deployed yet.

## Release checklist for version 2

1. **Back up** the production database in Supabase.
2. **Migrate**, once, with the production URLs set in the shell:
   ```bash
   npx prisma migrate resolve --applied 0_init   # tables already exist
   npx prisma migrate deploy
   ```
   The migration only adds tables and columns, so the current site keeps working. It also turns on Row Level Security.
3. **Set environment variables** in Vercel: `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `RESEND_API_KEY`, `EMAIL_FROM`. `DATABASE_URL`, `DIRECT_URL` and `BLOB_READ_WRITE_TOKEN` are already in use.
4. **Legal review** of `/privacy`, `/terms` and `/safety`. They are drafts. Indian matrimonial sites also need a named grievance officer.
5. **Merge** `sutra-v2` into `main`, which deploys it.
6. **Check** sign-up, photo upload, an interest, a chat and a password reset on the live site.

## Good to know

- Local development must not use the production database. `next dev` and Prisma both read `.env`.
- Members who joined before version 2 with placeholder details are asked to complete their profile at next sign-in, and are hidden from others until then.
- "Reviewed by Sutra" is given only by an administrator, including for bureau clients. Someone needs to work through the review queue.

## Not built

Email and phone verification, identity document checks, paid plans, push or email notifications for interests and messages, and horoscope matching.

# Continuing work on Sutra

Read this first, whether you are an engineer or an AI agent. Then open the document you need from the list in [README.md](README.md).

## Safety rules

1. **Check which database you are pointed at before you run anything.** On the owner's PC, `.env` holds the **production** database address, and Next.js and Prisma both load it. `npm run dev`, `npm run build`, `npm start`, `prisma` commands and `scripts/*` would all use production. Set `DATABASE_URL` and `DIRECT_URL` in your shell to a local database first: shell values win over the file. Set both: Prisma builds tables through `DIRECT_URL`. `npm run db:setup` refuses to run unless both are local; nothing else checks.
2. **Never use `prisma db push`, `prisma migrate dev` or `prisma migrate reset` against production.** Only `prisma migrate deploy` is safe there.
3. **The GitHub repository is public.** Never commit secrets, real people's details or account names. Never print secret values in logs or chat.
4. **A push to `main` goes live at once.** Apply the database migration first, and push only what has passed the checks below.
5. **Photos in production are real files in Vercel Blob.** Set `LOCAL_BLOB_DIR` locally so tests never touch them.
6. Privacy rules are enforced on the server, in the API routes. Never move one to the browser, and never weaken a privacy or safety check to make a test pass.

## Stack in one line

Next.js 16 (App Router), React 19, TypeScript, Tailwind 3, Prisma 5, Supabase PostgreSQL, Vercel Blob for photos, hosted on Vercel in Mumbai. No paid service is used.

## Product rules that must not change by accident

- Legal age: brides 18 or over, grooms 21 or over.
- Name, gender and date of birth are asked at sign-up, birth details in the first-run steps. A profile goes live only when `missingForLive` in `src/lib/profile-tiers.ts` finds nothing missing. The server requires the birth time answer, but not the place of birth.
- Phone number, email, date of birth, birth time and birth place stay hidden until both sides accept. Birth time and place also need horoscope sharing. A bureau can turn contact hiding off for its own client.
- Chat opens only after both sides accept.
- A member's horoscope is hidden from others unless the member turns sharing on.
- Hidden, blocked, suspended or unfinished profiles are invisible to others, photos included.
- Bureaus see only members who allow bureau introductions.
- "Reviewed by Sutra" is given only by an administrator. A member or bureau who edits a reviewed detail (`REVIEW_FIELDS` in `src/lib/profile-rules.ts`) or adds a photo puts the profile back in the review queue.
- Notifications carry no name, photo or message text.

## Writing for users

Plain words, short sentences, sentence case, Indian English. No jargon, exclamation marks or emoji. Say what happens next; an error says what to do. Use the words "profile", "interest", "match" and "biodata" the same way everywhere.

## Working on the code

- [ARCHITECTURE.md](ARCHITECTURE.md) has the code map and a "Where do I change…?" table.
- Read its section on navigation before you touch tabs, sheets or the Back button. That code depends on the order of browser history events.
- Add a database change as a new folder in `prisma/migrations`, named later than the last one, and only add tables or columns so the running site keeps working. Turn on Row Level Security for every new table, as the existing migrations do.
- When the data model changes, update `prisma/seed.ts` and `scripts/demo-profiles.ts` too.
- Prefer built-in Node features and free tools. Ask the owner before adding anything that needs an account or payment.

## Testing

| Level | Command | Needs |
| --- | --- | --- |
| Types | `npm run typecheck` | Nothing |
| Rules | `npm test` | Nothing |
| Build | `npm run build` | Shell set to a local database |
| Whole app in a browser | See below | Local PostgreSQL and Chrome |

**Browser tests are not in this repository.** They are kept on the owner's PC in `.sutra-work/`, which git ignores:

- `local.sh` runs everything against a local test database only, and refuses any other. `bash local.sh all` does the full cycle: migrate, types, rules, build, start on port 3100, every browser suite, stop. Run it with no command to list the rest.
- `e2e/*.mjs` are the suites: sign-up, matches and swipe, interests and withdrawal, chat, bureau, admin and access rules, safety, notifications, screenshots. `e2e/batches.txt` groups them, because the app allows only ten sign-ups an hour from one address and the limit resets when the test data is reloaded.
- `e2e/live.mjs` with `E2E_BASE` set to the live address checks production. It creates two temporary members, takes them through a match and a chat, and deletes them. Two or three runs an hour is the most the sign-up limit allows.
- `redesign/` holds the full product specification (`spec.md`), the audit (`findings.md`), engineers' notes (`followups.md`) and the plan.

`local.sh` depends on things outside `.sutra-work/`:

- `$TEMP/localenv.sh`, which exports the local `DATABASE_URL` and `DIRECT_URL` (`127.0.0.1:55432`), `DEMO_SEED_PASSWORD` and `LOCAL_BLOB_DIR`.
- A working folder named by `S` at its top. It runs the suites from `$S/e2e` (copy them there from `.sutra-work/e2e`), and the suites need `playwright-core` in `$S/tools` and Google Chrome. `e2e/lib.mjs` names these paths too.

It also expects a portable PostgreSQL 16 in `S`. If that folder has been cleaned up, install the npm package `@embedded-postgres/windows-x64` there, create a data folder with its `initdb`, and point `S` at it.

`npm run db:setup` builds tables with `prisma db push`, not the migrations. To try a new migration, use an empty local database and `npx prisma migrate deploy`.

## Releasing

Follow [OPERATIONS.md](OPERATIONS.md#release-a-change). In short: checks pass, scan the diff for secrets, migrate, push to `main`, watch the deployment, run the live check, look at the error log.

Work happens on a branch. `sutra-v2` mirrors `main`. `main-dating-app` is an older, separate version kept for reference; do not merge it.

## Before you finish

Update [PROJECT_STATUS.md](PROJECT_STATUS.md) and any document your change made wrong, in the same release.

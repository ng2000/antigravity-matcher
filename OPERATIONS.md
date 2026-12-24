# Running Sutra

How the live site is hosted, released, configured and repaired. This file names every setting and never contains a value.

## Where everything lives

| What | Where | Notes |
| --- | --- | --- |
| Code | GitHub, `ng2000/sutra-matrimonial-app` (public) | `main` is production |
| Website and API | Vercel project `sutra-matchmaking-platform` | Region `bom1` (Mumbai), set in `vercel.json` |
| Database | Supabase PostgreSQL, Mumbai (`ap-south-1`) | The app connects directly; Supabase's own API and sign-in are not used |
| Photos | Vercel Blob store `sutra-profile-photos-mumbai` | Private. An older US store is still connected, but has none of the photos added since the move |
| Emails | Resend, once configured | Off until its two settings are filled in |
| Notifications | Browser push services | No account needed; the server makes and stores its own keys |

The owner signs in to GitHub, Vercel and Supabase with their own accounts. No login is written down in this repository.

## Release a change

1. **Check.** Types, rules, build and browser tests pass (see [AGENTS.md](AGENTS.md#testing)).
2. **Scan for secrets.** Read `git diff origin/main..HEAD` for connection strings, tokens, keys and real people's details.
3. **Migrate the database first**, if there is a new folder in `prisma/migrations`. With the production addresses set:
   ```bash
   npx prisma migrate status    # shows what is waiting
   npx prisma migrate deploy    # applies it
   ```
   No migration removes a table or column, so the version already live keeps working in between.
4. **Push to `main`.** Vercel builds it and puts it live in about two minutes:
   ```bash
   git push origin <branch>:main <branch>:sutra-v2
   ```
5. **Verify.** The deployment shows Ready in Vercel, `/api/keepalive` answers `{"ok":true}`, the live check passes, and Vercel's runtime logs show no new errors.

Other branches also get a build on Vercel, but the database settings exist only for production, so pages that need data return an error there. Test locally instead.

GitHub refuses a push that adds files under `.github/workflows` unless the login has the `workflow` permission. The project uses Vercel's scheduler instead, so nothing there is needed.

## Undo a bad release

- **Fastest:** Vercel, Deployments, the previous production deployment, Instant Rollback. The free plan can go back one release only. After a rollback, new pushes do not go live until you undo the rollback or promote a newer deployment.
- **Or in code:** `git revert <commit>`, then push to `main`.
- Leave the database alone. Migrations never remove tables or columns, so the older code still runs.

## Settings and secrets

**Where they are kept**

| Place | Holds |
| --- | --- |
| Vercel, project, Settings, Environment Variables | Every production value. The live site reads only these |
| `.env` on the owner's PC (git ignores it) | The production database addresses, for running migrations |
| Table `ServerKey` in the database | The notification key pair, made by the server on first use |

**What each one does**

| Name | Secret | Set in production | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | Yes | Database through Supabase's connection pooler, port 6543, ending `?pgbouncer=true` |
| `DIRECT_URL` | Yes | Yes | Same database on port 5432; Prisma uses it for migrations |
| `PHOTOS_READ_WRITE_TOKEN` | Yes | Yes | Mumbai photo store. Used first |
| `BLOB_READ_WRITE_TOKEN` | Yes | Yes | Older photo store. Used only if the one above is missing |
| `PHOTOS_STORE_ID`, `PHOTOS_WEBHOOK_PUBLIC_KEY`, `BLOB_STORE_ID`, `BLOB_WEBHOOK_PUBLIC_KEY` | No | Yes | Added by Vercel with each store. The code does not read them |
| `SESSION_SECRET` | Yes | Yes | Left over; the code does not read it. Sessions are random tokens stored hashed, valid for 180 days |
| `RESEND_API_KEY`, `EMAIL_FROM` | Key: yes | **No** | Password reset emails. Both are needed, and `EMAIL_FROM` must be on a domain verified in Resend. Until then, "Forgot password" sends a request to staff in the admin portal |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | No | **No** | Contact address on public pages |
| `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_OPERATOR_CITY`, `NEXT_PUBLIC_GRIEVANCE_OFFICER` | No | **No** | Who runs the site, on the contact page. Each appears only when set |
| `NEXT_PUBLIC_APP_URL` | No | No | Site address for links and search engines. Defaults to the live address; set it when you add a domain |
| `LOCAL_BLOB_DIR`, `DEMO_SEED_PASSWORD` | No | Never | Local development only |

**Change a setting**

1. Vercel, project, Settings, Environment Variables. Edit it for **Production**. Mark secrets as Sensitive.
2. **Redeploy** (Deployments, latest, Redeploy). A change does nothing until the next deployment. `NEXT_PUBLIC_` values are fixed at build time, so they need a fresh build without the build cache.
3. If it is a database address, change `.env` on the PC as well.
4. Check the live site.

**Replace a secret** (do this at once if one may have leaked)

| Secret | How |
| --- | --- |
| Database password | Supabase, project, Database settings, reset the password. Put the new password in **both** `DATABASE_URL` and `DIRECT_URL` in Vercel and in `.env`, keeping the rest of each address the same, then redeploy. The site cannot reach the database between the reset and the redeploy, so do it at a quiet time. Percent-encode special characters in the password |
| Photo token | Vercel, Storage, the photo store. Issue a new token there, confirm `PHOTOS_READ_WRITE_TOKEN` in the project has the new value, then redeploy and upload a test photo |
| Email key | Create a new key in Resend, change `RESEND_API_KEY`, redeploy, then delete the old key |
| Notification keys | Delete the `push` row in `ServerKey` and every row in `PushSubscription`. The server makes a new pair. Members must turn notifications off and then on again: until then the phone keeps its old subscription and gets nothing |
| Everyone's sign-in | Delete all rows in `Session`. Everyone signs in again |

## Administrator access

- Administrators create staff, bureau and member accounts in the admin portal. Public sign-up never creates an administrator.
- To give an existing account admin rights without the portal, use the Supabase SQL editor: `update "User" set role = 'ADMIN' where email = '…';` then open `/admin`. Use an account whose profile is unfinished (a new sign-up is one): a finished member profile stays visible to other members.
- A forgotten administrator password can be reset by another administrator in the portal. If there is none, sign up a new account and use the step above.
- Passwords are stored as bcrypt hashes. Nobody can read one; it can only be replaced.

## Keeping the free database awake

Supabase pauses a free project after about a week with too little activity, and it stays off until someone resumes it in the dashboard. `vercel.json` therefore calls `/api/keepalive` four times a day, which runs a few tiny queries.

- See the runs in Vercel, project, Settings, Cron Jobs.
- If the database is ever paused: Supabase dashboard, the project, Resume project. Data is kept.

## Backups

The free Supabase plan has no backups you can restore from the dashboard. Before a risky change, and regularly once real members join, save a copy with the PostgreSQL tools (version 17 or later, to match the server):

```bash
pg_dump "$DIRECT_URL" --schema=public --no-owner -Fc -f sutra-backup.dump
```

Keep the file private: it holds members' personal details. Photos are not in it. To restore into an empty database: `pg_restore --no-owner -d "<its address>" sutra-backup.dump`.

## Demonstration members

Production holds 100 invented members (emails at `demo.sutra.example`, profile IDs starting `SUT-D`, drawn pictures). **Remove them before inviting real people**, with the production database addresses and photo token set in the shell, and `LOCAL_BLOB_DIR` not set:

```bash
npx tsx scripts/demo-profiles.ts --remove
```

Running it without `--remove` adds them. It touches only those accounts.

## Free plan limits to watch

- **Vercel Hobby is for non-commercial use.** Move to Pro before charging members or running the site as a business. Scheduled jobs run at most once a day each, which is why there are four.
- **Supabase Free:** 500 MB of database, and the pause described above.
- **Vercel Hobby keeps logs for about an hour**, so look soon after a problem.

## Troubleshooting

| Problem | Look at |
| --- | --- |
| Every page with data fails | Is the Supabase project paused? Are `DATABASE_URL` and the password current? |
| Error about a missing column or table after a release | A migration was not applied: `npx prisma migrate deploy` |
| Photos do not load or upload | `PHOTOS_READ_WRITE_TOKEN`, and that the photo store is still connected to the project |
| "Too many attempts" | The rate limiter ([limits](USER_GUIDE.md#5-limits)). It clears by itself; counters are in the `RateLimit` table |
| New code is not showing | Did the build pass? Was there a rollback? Installed apps update after they are closed and reopened |
| A page is slow now and then | First compare with another network: the free `.vercel.app` address is known to stall on some connections (see [PROJECT_STATUS.md](PROJECT_STATUS.md)). Then search the runtime logs for `[slow]` (a step over 1.5 seconds, with its name) and `[page]` (each dashboard load). If a request that stalled has no line there, it never reached the server |
| A member cannot sign in | Admin portal: check the account is active, then use the password reset there. For a member it needs a phone number on the profile, and you must call it first |
| Notifications do not arrive | They need the member's permission in the browser. On iPhone the site must be added to the Home Screen first. Message alerts come at most once in 10 minutes |

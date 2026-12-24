# Sutra architecture

How the app is built. Start at [README.md](README.md). Working rules are in [AGENTS.md](AGENTS.md). Deploy, secrets and migrations are in [OPERATIONS.md](OPERATIONS.md). Screens are described in [USER_GUIDE.md](USER_GUIDE.md). What is left is in [PROJECT_STATUS.md](PROJECT_STATUS.md).

One Next.js app serves the public site, three portals and the API. There is no separate backend or mobile backend.

| Portal | Path | Role in `User.role` |
| --- | --- | --- |
| Member | `/dashboard` | `USER` |
| Marriage bureau | `/bureau` | `BUREAU` |
| Administrator | `/admin` | `ADMIN` |

Public pages: `/`, `/login` (sign in and sign up), `/forgot-password`, `/reset-password`, `/contact`, `/safety`, `/privacy`, `/terms`, `/offline`.

## Stack

| Part | Version or service |
| --- | --- |
| Framework | Next.js 16.5.3 (App Router), React 19.3.1, TypeScript 5.7.2 |
| Styling and icons | Tailwind CSS 3.4.17, lucide-react 1.96.0 |
| Data | Prisma 5.22.0, Supabase PostgreSQL (direct connection, no Supabase SDK) |
| Validation and passwords | zod 4.6.7, bcryptjs 2.4.3 |
| Photos | sharp 0.35, @vercel/blob 2.4 (private access) |
| Horoscope | astronomy-engine 2.1 |
| Hosting | Vercel, functions in `bom1` (Mumbai), see `vercel.json` |
| Email (optional) | Resend HTTP API |
| Android | Capacitor 6 shell in `mobile/` |

`npm run build` runs `prisma generate && next build`. It does not apply migrations (see [OPERATIONS.md](OPERATIONS.md)).

## High-level design

```mermaid
flowchart LR
  subgraph clients["Clients"]
    web["Browser"]
    pwa["Installed PWA"]
    android["Android shell (Capacitor WebView)"]
    sw["Service worker"]
  end
  subgraph vercel["Vercel"]
    cdn["CDN: static files"]
    app["Next.js pages and /api routes, bom1"]
    cron["Cron: /api/keepalive"]
  end
  db[("Supabase PostgreSQL")]
  blob[("Private Vercel Blob: photos")]
  meteo["Open-Meteo geocoding"]
  resend["Resend email (optional)"]
  push["Browser push services"]

  web --> cdn
  pwa --> sw --> cdn
  android --> cdn
  cdn --> app
  cron --> app
  app --> db
  app --> blob
  app -->|"place name only"| meteo
  app -->|"reset link"| resend
  app -->|"empty alert"| push
  push --> sw
```

## Low-level design

```mermaid
flowchart TD
  req["Request"] --> proxy["src/proxy.ts: same-origin check on writes to /api"]
  proxy --> route["Page or route handler"]
  route --> session["auth.ts: cookie, SHA-256, Session row, account ACTIVE"]
  session --> checks["Role, ownership, approval, visibility and block checks"]
  checks --> valid["zod validation and rate limit"]
  valid --> domain["Domain rules in src/lib"]
  domain --> prisma["Prisma"] --> db[("PostgreSQL")]
  domain --> sanitize["privacy.ts: remove what this viewer may not see"] --> reply["JSON"]
  checks --> photo["photo-access.ts: original, thumbnail or blurred"] --> blob[("Private Blob")]
```

Request notes:

- Portal pages are server components. They check the session and role, then hand data to a client app (`MemberApp`, `BureauApp`, `AdminApp`).
- Client code calls the API through `request()` in `src/lib/client.ts` (15 s timeout, 60 s for uploads).
- A signed-out visit to a portal goes to `/login?next=...`. `safeNext()` accepts only the three portal paths.
- Work that must not delay a reply (last-active time, alerts, reset email) runs in `after()`.

## Sessions and sign-in

| Item | Rule |
| --- | --- |
| Token | 32 random bytes. Only its SHA-256 hash is stored in `Session`. |
| Cookie | `sutra_session`, HttpOnly, SameSite=Lax, Secure in production, 180 days from sign-in. |
| Password | bcrypt cost 10. 8 to 72 characters (an admin creating an account or resetting a password may use up to 128). |
| Suspended or banned account | Sessions stop working at once. Suspending also deletes them. |
| Sign-out everywhere else | `DELETE /api/account/sessions`, and automatically on password change. |
| Password reset | Ends all sessions of that account and removes its notification subscriptions. A password change or "Sign out other devices" does the same for every phone except the one in use. |
| Last active | `lastActiveAt` is written at most once in 10 minutes. |

Sign-up creates an account with role `USER` or `BUREAU` only. A new bureau is `PENDING`. An `ADMIN` can create any role.

## Authorization and same-origin protection

- Every route checks the session and role itself. Ids sent by the client are checked for ownership.
- A bureau acts only for its own offline clients (`ownClient()` in `visibility.ts`).
- `PUBLIC_PROFILE` (`visibility.ts`) is the one definition of "others may see this": profile `ACTIVE`, onboarded, and either the member's account is active or the client's bureau is approved and active.
- A block removes two members from each other's search, interests, chat and photos.
- `src/proxy.ts` refuses non-GET API calls whose `Origin` is another host, or that the browser marks cross-site.
- Row Level Security is on for every table with no policies. A test enforces this for new tables.

## Privacy rules

| Data | Who sees it (besides owner, managing bureau, admin) | Enforced in |
| --- | --- | --- |
| Phone and email | A match. Anyone who can open the profile if `hideContactInfo` is off. Interest and chat lists show them only after a match. | `privacy.ts`, `api/interests`, `api/messages` |
| Bureau contact used for a client with none | Same rule as above | `client-contact.ts` |
| Exact date of birth | A match only. Others see the age. | `privacy.ts` |
| Rashi, nakshatra, manglik | `shareHoroscope` on and the birth question answered, but not with "We do not use horoscopes" | `privacy.ts`, `sharesHoroscope()` |
| Gotra | `shareHoroscope` on, and the answer is not "We do not use horoscopes" | `privacy.ts` |
| Birth time, part of day, place, time answer | Sharing on and matched | `privacy.ts` |
| Birth coordinates and time zone | No screen, ever | `withoutCoordinates()` |
| Guna milan score | Both share, both answered, bride and groom. A bureau gets it for its own chosen client. | `gunaBetween()` |
| Community "Prefer not to say" | Others see no community | `shownCommunity()` |
| Name of the relative who made the profile | A match only | `contactPersonFor()` |
| Old unchosen default answers | Hidden from others | `withoutUnconfirmedDefaults()` |
| Photos | Anyone who may open the profile. With `blurPhotos` on, blurred until matched. A bureau also needs approval and `visibleToBureaus`. | `photo-access.ts` |
| Who may change photos | Owner, managing bureau, admin | `candidate-photo-access.ts` |
| Columns read for another person | An explicit list, so new columns are not sent by accident | `candidate-select.ts` |
| Biodata export | Own profile, own client, accepted match, or admin | `api/audit` |

- An admin may tighten a member's privacy choices, never loosen them (`refuseLoosening()`).
- `GET /api/profile/preview` shows a member their profile through the same sanitizer.
- A new member's first photo turns blur on, then the app asks who may see it.

## API routes

"Signed in" means any role.

| Route | Methods | Who | Purpose |
| --- | --- | --- | --- |
| `/api/auth/register`, `/login` | POST | Public | Create account, sign in |
| `/api/auth/logout` | POST | Public | Sign out, forget this phone's alerts |
| `/api/auth/me` | GET | Signed in | Current user |
| `/api/auth/forgot-password`, `/reset-password` | POST | Public | Email reset link, use it |
| `/api/account` | PATCH, DELETE | Member (PATCH); member or bureau (DELETE) | Change sign-in email; delete account, photos and data |
| `/api/account/password`, `/sessions` | POST, DELETE | Signed in | Change password; sign out other devices |
| `/api/profile` | GET, PATCH | Member | Own profile; go live; confirm old details |
| `/api/profile/preview` | GET | Member | Profile as others see it (`?match=1` for after a match) |
| `/api/profile/photos`, `/photos/[id]` | GET, POST; PATCH, DELETE | Member, managing bureau, admin | List, upload, reorder, delete |
| `/api/photos/[id]/image` | GET | Signed in and allowed | Stream a photo |
| `/api/candidates` | GET | Signed in | Search and ranked matches |
| `/api/candidates` | POST, PATCH | Bureau | Add or edit an offline client |
| `/api/candidates/[id]` | GET, DELETE | Signed in; DELETE managing bureau or admin | Full profile; delete |
| `/api/candidates/[id]/view` | POST | Member | Record a profile view |
| `/api/preferences` | GET, PUT, POST, DELETE | Member or bureau; PUT needs a member profile; POST, DELETE bureau | Partner preferences; bureau client briefs |
| `/api/interests` | GET, POST, PATCH | Member, bureau | List, send, answer, withdraw |
| `/api/messages` | GET, POST | Member | Threads, messages, send |
| `/api/me/summary` | GET | Member | Badge counts, new matches, last alert kind |
| `/api/shortlist` | POST | Member, bureau | Toggle saved |
| `/api/passes` | POST, DELETE | Member | "Not for me" and undo |
| `/api/blocks` | GET, POST, DELETE | Member | Block list |
| `/api/reports` | POST | Signed in | Report a profile, optionally with the last 20 messages |
| `/api/audit` | POST | Signed in, for a profile they can open | Log contact view or biodata export |
| `/api/places` | GET | Signed in | Town search |
| `/api/push/key`, `/subscribe` | GET; POST, DELETE | Member | Web push setup |
| `/api/bureau/profile` | PATCH | Bureau | Business details |
| `/api/bureau/notes` | GET, PUT, DELETE | Bureau | Private follow-up stages and notes |
| `/api/support` | POST | Public | Password help or contact message |
| `/api/admin/overview` | GET | Admin | Counts and paged review lists |
| `/api/admin/users`, `/users/[id]` | GET, POST; PATCH | Admin | Accounts, create, suspend, ban |
| `/api/admin/users/[id]/password` | POST | Admin | Set a password |
| `/api/admin/candidates/[id]` | GET, PATCH | Admin | Review and edit a profile |
| `/api/admin/bureaus/[id]` | PATCH | Admin | Approve or reject |
| `/api/admin/reports/[id]` | PATCH | Admin | Resolve or dismiss |
| `/api/admin/support`, `/support/[id]` | GET; PATCH | Admin | Open requests; close them |
| `/api/keepalive` | GET | Public | Keeps the database active |

## Code map

| Path | Holds |
| --- | --- |
| `src/app/` | Pages, `api/` routes, `manifest.ts`, `robots.ts`, `sitemap.ts`, `opengraph-image.tsx`, `globals.css` |
| `src/components/member/`, `bureau/`, `admin/` | The three portal UIs |
| `src/components/site/` | Sign up, sign in and public page frames |
| `src/components/ui/` | Shared controls, `Sheet`, history hooks (`index.tsx`), `sheet-stack.ts`, form fields |
| `src/components/` (top level) | Portal shell, account settings, photos, biodata, place box, PWA registration |
| `prisma/` | Schema, migrations, local-only seed and its guard |
| `scripts/demo-profiles.ts` | Adds or (`--remove`) deletes 100 demo members. It uses whatever database and photo store the shell points at. |
| `public/` | `sw.js`, icons, screenshots |
| `src/proxy.ts` | Same-origin check on API writes |
| `tests/`, `mobile/` | Unit tests; Android shell |

| `src/lib/` file | One line |
| --- | --- |
| `admin-rules.ts` | What an admin account edit copies to the profile |
| `api.ts` | `readJson`, `fail`, client IP |
| `auth.ts` | Sessions, role home paths, audit log writer |
| `birth.ts` | Birth answer constants and rules, safe for the client |
| `birth-chart.ts` | Server: chart results for exact, rough and unknown times |
| `branding.ts` | App name, URL, support and operator details, legal date |
| `candidate-photo-access.ts` | Who may manage photos |
| `candidate-select.ts` | Columns read for cards and profiles |
| `client-contact.ts` | Bureau contact fallback for clients |
| `client.ts` | Browser fetch helper |
| `completion.ts` | Recalculate the stored completion score |
| `constants.ts` | Religions, communities, cities, other lists |
| `data/places-in.json` | Indian towns from GeoNames (CC BY 4.0), server only |
| `date-of-birth.ts` | Date boxes and legal age (21 groom, 18 bride) |
| `email.ts` | Resend sender |
| `field-errors.ts` | Plain validation messages |
| `format.ts` | Age, height, income formatters |
| `horoscope.ts` | Lahiri chart and Ashtakoot guna milan, pure |
| `horoscope-fill.ts` | Birth fields on save, stored view, `gunaBetween` |
| `interest-rules.ts` | Interest state machine |
| `matching.ts` | Match score, completion score, "Active today" |
| `next-path.ts` | Safe return path after sign-in |
| `phone.ts` | One stored and shown phone format |
| `photo-access.ts` | Original or blurred, per viewer |
| `places.ts` | Town search, city to state, birth place lookup, time zones |
| `prisma.ts` | Shared client that logs slow queries |
| `privacy.ts` | Response sanitizer |
| `profile-rules.ts` | Shared zod fields, review fields, profile codes, admin privacy guard |
| `profile-tiers.ts` | Required answers, blanks, checklist, profile rows |
| `push.ts`, `push-alert.ts`, `push-client.ts` | Sending, deciding whether to send, browser side |
| `rate-limit.ts` | Database-backed limiter |
| `report-records.ts` | Report evidence and records kept at account deletion |
| `signup.ts` | Three sign-up screens |
| `slow.ts` | Slow-step logging |
| `storage.ts` | Photo storage: Blob, or a local folder in development |
| `support.ts` | Support form rules and replies |
| `theme-color.ts` | Browser bar colour per theme |
| `thumbnail.ts` | Small photo copy |
| `visibility.ts` | Public profile, bureau and block filters |
| `voice.ts` | Wording by who made the profile ("you", "Asha", "the client") |

## Database

PostgreSQL through `DATABASE_URL` and `DIRECT_URL`. Schema: `prisma/schema.prisma`.

| Table | Holds |
| --- | --- |
| `User` | Login, password hash, role, status |
| `Session` | Hashed session tokens |
| `PasswordResetToken` | Hashed single-use reset links |
| `RateLimit` | Request counters |
| `BureauProfile` | Bureau details and approval |
| `CandidateProfile` | A bride or groom, member or bureau client (`userId` null) |
| `CandidatePhoto` | Storage paths, order, cover flag |
| `PartnerPreference` | Member preferences or bureau client briefs |
| `Interest` | One row per direction between two profiles |
| `Shortlist` | Saved profiles (member or bureau) |
| `Block`, `Pass` | Blocked people; "Not for me" |
| `ProfileView` | Who opened whose profile, last time |
| `BureauNote` | Pipeline stage and private note |
| `Message` | Chat messages and read time |
| `Report` | Reports, evidence, resolution |
| `AuditLog` | Recorded actions |
| `SupportRequest` | Password help and contact messages |
| `PushSubscription` | One row per phone with alerts on |
| `ServerKey` | Push signing key the server made |

Migrations in `prisma/migrations/`, in order:

1. `0_init`
2. `20261224000000_release_foundations`
3. `20261225000000_horoscope_activity_views`
4. `20261226000000_share_horoscope`
5. `20261227000000_profile_tiers_birth_details`
6. `20261228000000_support_push_and_release_two`

## Matching and scoring

`GET /api/candidates`:

1. Database filters: `PUBLIC_PROFILE`, blocks, search filters. For member browsing also the preferred gender and age range, and it leaves out passed or already answered people (a text search still finds them).
2. Scores up to the 3,000 newest rows in memory, then returns 24 per page.
3. Order: people who sent you a pending interest, score, has a photo, completion score, newest.

Only stated preferences count, and only where the profile has an answer. A height range of 140 to 200 cm or wider counts as no preference.

| Criterion | Weight | Half credit |
| --- | --- | --- |
| Age | 20 | Within 2 years |
| Religion, City | 15 each | City in a preferred city's state |
| Height, Community, Income | 10 each | Height within 5 cm; income at least 80% |
| Marital status | 8 | |
| Education, Diet | 6 each | |

A missed "must have" (religion or city) caps the score at 42 and hides the profile from default browsing, unless that person sent you an interest. A first preference set is created at go-live.

## Profile tiers and going live

Rules are in `profile-tiers.ts`. Sign-up is 3 screens, then first run is 6 steps: background, birth, basics, work, photo, check.

A member is shown to others only after `onboardedAt` is set. That needs:

- religion, community (where the religion has a list), mother tongue
- the birth time answer, plus the time or part of day it implies
- marital status, children (if married before), height, diet
- city, education, work
- a yes or no on bureau visibility, a relative's own name if not "Self", legal age

A photo is not required. A shown profile cannot lose a required answer. Bureau clients are live when created. Admin-created members still do first run. Older live profiles without `detailsConfirmedAt` are asked to confirm their details once.

Completion score weights: core 45, photo 15, birth 10, about 8, phone 6, family 6, lifestyle 4, work 3, interests 3. 70 is "Nearly complete", 95 is "Complete".

Review: `verificationStatus` becomes `VERIFIED` only through an admin. A change to a reviewed field, or a new non-admin photo upload, sends it back to `PENDING`.

## Birth details, places and horoscope

- Answers: `EXACT`, `ROUGH` (at most 4 hours), `UNKNOWN`, `NOT_USED`. Empty means not asked.
- Rashi, nakshatra and manglik are calculated on save, never typed. Rough or unknown times keep a value only when it holds for the whole period, and never give manglik.
- Indian towns come from the bundled list. Other places are looked up at Open-Meteo (name only, 1.5 s timeout). A failed lookup counts as not found.
- Time zones are applied per date (`utcOffsetMinutes`).
- Screens import `birth.ts` only. The astronomy library and the town list stay on the server.

## Interest rules

Statuses: `PENDING`, `ACCEPTED`, `DECLINED`, `WITHDRAWN`.

| Action | By | Allowed from | Result |
| --- | --- | --- | --- |
| Send | Sender | Nothing, or own `WITHDRAWN` | `PENDING` |
| Send to someone who already sent you one | Their recipient | Theirs `PENDING` or `DECLINED` | `ACCEPTED` |
| Send again after being declined | Sender | | Refused |
| Accept | Recipient | `PENDING`, `DECLINED` | `ACCEPTED` |
| Decline or end match | Recipient | `PENDING`, `ACCEPTED` | `DECLINED` |
| Withdraw or end match | Sender | `PENDING`, `ACCEPTED` | `WITHDRAWN` |
| Undo decline | Recipient | `DECLINED` | `PENDING` |

- Sending needs a live, `ACTIVE` profile. A bureau must be approved, and answers for its offline clients.
- Updates are refused (409) if the status changed since the screen loaded it.
- Blocking declines or withdraws open interests and matches and removes shortlists.

## Chat

- Needs an accepted interest, no block, and a public profile with a login on the other side. A suspended profile cannot chat.
- HTTP polling, no sockets: every 4 s for new messages (`afterId`), every 10 s after 60 s of no activity, only while the tab is visible.
- 50 messages per page (`beforeId` for older). Up to 1,000 characters. Read state is `readAt`.
- The thread list refreshes every 15 s (not behind an open chat on a phone). Member badge counts refresh every 30 s. Both only while the tab is visible.

## Photos

| Step | Rule |
| --- | --- |
| Upload | JPEG, PNG or WebP, checked by file bytes; under 4 MB; 6 per profile |
| Stored | Three WebP files: full (max 1600 px), blurred preview (480x640), thumbnail (480 px wide). Re-encoding removes EXIF and location. |
| Serving | Access is checked first; the server picks the file. `?size=thumb` or `?v=blurred` can only ask for less. Private cache for 5 minutes. |
| Old photos | A missing thumbnail is made on first request |
| Token | `PHOTOS_READ_WRITE_TOKEN` if set, otherwise `BLOB_READ_WRITE_TOKEN`. One token is used for all reads and writes, so the files must be in that store. |
| Development | `LOCAL_BLOB_DIR` stores files on disk. Ignored on Vercel. |

## Web push

- The alert has **no payload**. The service worker then asks `/api/me/summary?push=1` which of three kinds it was and shows a fixed line (interest, match, message).
- The server makes the signing key on first use and keeps it in `ServerKey`. No environment variable is needed.
- Only known push service addresses are accepted. Up to 5 phones per member. Dead subscriptions (404, 410) are removed.
- Alerts go to members only. A message alert is skipped if that phone had any alert in the last 10 minutes.

## Support requests and password recovery

| Email configured? (`RESEND_API_KEY` and `EMAIL_FROM`) | `/forgot-password` does |
| --- | --- |
| Yes | Emails a one-hour, single-use link |
| No | Saves a `SupportRequest`. The admin calls the phone on the profile, then sets a new password with "Confirmed by a call" ticked. A member with no phone on the profile cannot be reset. |

`/contact` also creates a `SupportRequest`. The reply never says whether an account exists. Before a profile is deleted (by its owner, its bureau or an administrator), the reasons and number of its open reports are copied to the audit log. Chat messages attached to them are not kept.

## Rate limits

Fixed windows in the `RateLimit` table, shared by all instances (`rate-limit.ts`).

| Action | Limit |
| --- | --- |
| Sign in | 8 per 15 min per IP and email; 60 per 15 min per IP |
| Sign up / use reset link | 10 per hour / 20 per hour, per IP |
| Forgot password | 3 per hour per email; 10 per hour per IP |
| Support | 5 per hour per IP; 3 per day per email or phone |
| Password check (change email, password, delete) | 5 per 15 min |
| Interests / messages | 60 per day / 40 per minute |
| Text search / town search | 90 / 120 per 10 min |
| Reports / new bureau clients | 20 / 30 per day |
| Audit log / push subscribe | 100 / 20 per hour |

## Keep-alive and slow-step logs

- `vercel.json` calls `/api/keepalive` at 01:30, 07:30, 13:30 and 19:30 UTC (07:00, 13:00, 19:00, 01:00 IST) so the free database is not paused. It writes one counter row, returns `{ ok: true }` and is limited to 30 calls an hour.
- Any database query, photo storage call or dashboard step over 1.5 s logs `[slow] <label> <ms>ms`. Each dashboard load logs `[page] dashboard <ms>ms`. No personal data is logged by these lines.

## Service worker (`public/sw.js`)

- Never caches `/api/*`. Page loads are network-first with `/offline` as fallback.
- Icons and `/_next/static/` are served from cache and refreshed in the background.
- Handles push and notification clicks (focuses an open window, else opens one).
- Change `CACHE_NAME` when cached files must be replaced.
- The install card (`PwaManager.tsx`) can be snoozed for 14 days.

## Navigation and history

The address holds the view, so Back, refresh and the Android back button work.

| Portal | `?tab=` values |
| --- | --- |
| Member | `matches` (home), `interests`, `chats`, `saved`, `you`, `preferences` (a screen) |
| Bureau | `directory`, `clients`, `introductions`, `followups`, `bureau` |
| Admin | `overview`, `reports`, `profiles`, `bureaus`, `accounts`, `requests` |

| Tool (`components/ui/`) | Use |
| --- | --- |
| `useTab` | Tabs. Leaving home adds one entry; tab to tab replaces it. |
| `useUrlState` | A view over a tab (`chat`, `view`) |
| `useStepHistory` | Step flows (`step`) |
| `Sheet` | Dialogs. Each open sheet owns a history entry. |
| `sheet-stack.ts` | Ordering of sheet entries and address changes; `setBackGuard` |

Read before editing:

- `history.back()` is asynchronous. After a sheet, navigate with `close(then)`, `onClosed` or `afterSheets()`. A push made while a sheet entry is on top gets undone.
- `history.state` carries `up`, `sub`, `urlKey`, `direct` and `sheets` (`flow` and `depth` in step flows). Use the hooks; do not overwrite the state with `null` inside a portal.
- A form with typed text must pass `dirty` to `Sheet`. Use `history={false}` only for a confirm over a sheet.
- Full-page forms with unsaved changes use `setBackGuard` (one at a time).
- The `popstate` listeners in `sheet-stack.ts` are registered at load, in a set order. Keep it.
- The member Matches view stays mounted but hidden, to keep filters and scroll.

## Security headers (`next.config.mjs`)

- Content Security Policy limited to the site's own origin, no framing, no plugins. Photo responses set a stricter sandbox policy.
- `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, camera, microphone and location off. `X-Powered-By` is off.

## Tests

`npm test` runs these with the Node test runner through tsx. `npm run typecheck` checks types.

| File in `tests/` | Covers |
| --- | --- |
| `rules.test.ts` | Age, interests, matching, cities, phones, privacy, visibility, reviews, reports |
| `tiers.test.ts` | Blank defaults, go-live list, checklist, wording, profile rows |
| `horoscope.test.ts` | Ayanamsa, charts, guna milan tables |
| `birth.test.ts` | Time entry, parts of day, rough and unknown times |
| `places.test.ts` | Town search, city resolution, places outside India |
| `signup.test.ts` | Sign-up screens and email typo hints |
| `date-of-birth.test.ts` | Date boxes |
| `field-errors.test.ts` | Validation messages |
| `migrations.test.ts` | Every new table has Row Level Security |
| `support.test.ts` | Return path, support form, callable phone |
| `admin.test.ts` | Admin account edits, report note length |
| `push.test.ts` | Signing, endpoint list, sending rules, service worker lines |

A new test file must be added to the `test` script in `package.json`.

## Android wrapper (`mobile/`)

- Capacitor WebView, app id `app.sutra.matchmaking`, that loads the hosted site. Web changes need no new app build.
- `SUTRA_APP_URL` overrides the address at `cap sync` time. Only that host opens inside the app.
- The only declared permission is internet. Build steps: [mobile/README.md](mobile/README.md). No iOS project is in the repository.

## Where do I change...?

| Task | Files |
| --- | --- |
| Add a profile field | `prisma/schema.prisma` + migration, `profile-rules.ts`, `profile-tiers.ts`, `api/profile`, `api/candidates`, `api/admin/candidates/[id]`, `candidate-select.ts`, `privacy.ts`, the forms |
| Required answers, checklist, profile rows | `lib/profile-tiers.ts` |
| Who sees what | `lib/privacy.ts`, `visibility.ts`, `photo-access.ts` |
| Match weights or filters | `lib/matching.ts`, `api/candidates/route.ts` |
| Interest behaviour | `lib/interest-rules.ts`, `api/interests/route.ts` |
| Dropdown lists | `lib/constants.ts` |
| Screen wording about a profile | `lib/voice.ts` |
| Name, URL, support and legal details | `lib/branding.ts` and its variables; `app/privacy`, `terms`, `safety` |
| Colours and theme | `tailwind.config.ts`, `app/globals.css`, `lib/theme-color.ts` |
| Upload limits and image sizes | `api/profile/photos/route.ts`, `lib/thumbnail.ts` |
| Notification text or timing | `public/sw.js`, `lib/push.ts`, `lib/push-alert.ts` |
| Rate limits | The `rateLimit()` call in the route |
| Schedules and region | `vercel.json` |
| Headers and CSP | `next.config.mjs` |
| New table | Schema, migration with Row Level Security enabled |

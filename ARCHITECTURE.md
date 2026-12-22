# Sutra System Architecture

This document describes the deployed Sutra application: which services host each part, how requests move through the system, and where application data and photos are stored.

## HLD — High-Level Design

```mermaid
flowchart LR
  subgraph clients["Client applications"]
    web["Web browser"]
    pwa["Installable PWA"]
    android["Android app shell<br/>Capacitor WebView"]
    sw["PWA service worker<br/>offline fallback + static cache"]
  end

  subgraph vercel["Vercel platform"]
    cdn["Global CDN<br/>Next static assets, icons, manifest"]
    functions["Next.js 14 App Router<br/>server-rendered pages + Node.js Functions<br/>region: bom1 (Mumbai)"]
  end

  subgraph sutra["Application layers"]
    portals["React portals<br/>Member · Bureau · Admin"]
    routes["API route handlers<br/>authentication, profiles, matches,<br/>interests, messages, bureau, admin"]
    policy["Session, role, privacy<br/>and consent checks"]
    matching["Candidate filtering<br/>and weighted match scoring"]
    prisma["Prisma ORM"]
  end

  subgraph managed["Managed data services"]
    postgres[("Supabase PostgreSQL<br/>ap-south-1 (Mumbai)")]
    blob[("Private Vercel Blob<br/>original profile photos<br/>and blurred previews")]
  end

  github["GitHub repository<br/>main branch"]
  deploy["Vercel automatic build<br/>Prisma generate + Next.js build"]

  web --> cdn
  pwa --> cdn
  android --> cdn
  pwa --> sw
  sw -->|"cache static assets;<br/>network-first navigation"| cdn
  sw -.->|"never caches /api/*"| routes
  cdn --> functions
  functions --> portals
  portals --> routes
  routes --> policy
  policy --> matching
  policy --> prisma
  matching --> prisma
  prisma --> postgres
  routes -->|"authorized photo upload/read"| blob
  github --> deploy --> functions
```

### HLD responsibilities

| Area | Served or powered by | Responsibility |
| --- | --- | --- |
| Web UI and server rendering | Next.js 14, React 18, Vercel Functions | Public pages, sign-in, and the member, bureau, and admin portals. |
| Static delivery | Vercel global CDN | Next.js static bundles, icons, manifest, and other public static assets. |
| Server-side application and API | Vercel Functions in `bom1` | Authenticated pages and `/api/*` handlers. The `regions` setting is in `vercel.json`. |
| Relational data | Supabase PostgreSQL in `ap-south-1` | Accounts, sessions, profiles, preferences, interests, shortlists, messages, bureau records, reports, and audit records. Prisma connects through `DATABASE_URL` and `DIRECT_URL`. |
| Profile media | Private Vercel Blob | Original images and privacy-blurred previews. PostgreSQL stores photo metadata and Blob paths, not the image bytes. |
| Progressive web app | Web App Manifest + `public\sw.js` | Install metadata, offline fallback, and caching of selected static assets. API requests are not cached. |
| Android | Capacitor WebView shell | Loads the hosted Sutra web application; `SUTRA_APP_URL` selects the app URL. |
| Production delivery | GitHub `main` → Vercel | A push to `main` starts the Vercel build and production deployment. |

The browser, PWA, and Android shell use the same application and API. There is no separate mobile backend. Runtime secrets such as database and Blob credentials are provided through the deployment environment and are not stored in this document or source control.

## LLD — Low-Level Design

```mermaid
flowchart TD
  user["User action<br/>sign in, search, update, message, or upload"]
  next["Next.js page or API route<br/>Vercel Node.js Function · bom1"]
  auth["getCurrentUser / getPhotoViewer<br/>read sutra_session cookie"]
  hash["SHA-256 the opaque cookie token"]
  session[("Prisma: Session lookup<br/>expiry + User + role/profile")]
  guard["Route authorization<br/>role, profile ownership,<br/>bureau approval, privacy/consent"]
  domain["Domain handlers<br/>profiles, preferences, interests,<br/>shortlists, messages, reports,<br/>bureau and admin operations"]
  match["Candidate route<br/>active-profile filters + search<br/>weighted score + rank"]
  prisma["Prisma Client"]
  db[("Supabase PostgreSQL")]
  json["JSON/page response"]
  ui["React UI updates<br/>loading, results, errors"]

  login["POST /api/auth/login or /register"]
  accountLookup["Look up account by email"]
  bcrypt["bcryptjs compare or hash password"]
  createSession["Create Session row<br/>set HttpOnly, SameSite=Lax cookie<br/>180-day expiry"]
  authReply["Return user + role redirect<br/>cookie is set on response"]

  upload["POST /api/profile/photos"]
  validate["Validate image type, bytes,<br/>4 MB limit, and six-photo limit"]
  sharp["Sharp creates 480×640<br/>blurred WebP preview"]
  blobWrite[("Private Vercel Blob<br/>store original + preview")]
  photoRow["CandidatePhoto metadata<br/>Blob paths, order, cover flag"]

  image["GET /api/photos/[id]/image"]
  access["Check owner/admin/bureau/member access<br/>and accepted-interest rules"]
  blobRead["Read authorized original<br/>or blurred preview from Blob"]

  user --> next
  next --> login --> accountLookup --> db
  db --> bcrypt --> createSession --> prisma
  createSession --> authReply --> ui
  next --> auth --> hash --> session --> db
  session --> guard
  guard --> domain
  guard --> match --> prisma
  domain --> prisma --> db
  db --> json --> ui
  ui --> user

  user --> upload --> auth
  guard --> validate --> sharp --> blobWrite
  blobWrite --> photoRow --> prisma
  user --> image --> auth
  guard --> access --> blobRead --> ui
```

### Request and data flow

1. **Authentication:** login looks up the account in PostgreSQL and checks the submitted password with `bcryptjs`. On success, the app generates a random session token, stores only its SHA-256 hash in `Session`, and sets the raw token in an HTTP-only `sutra_session` cookie. The cookie has `SameSite=Lax`, is secure in production, and expires after 180 days. Authenticated pages and APIs resolve that session back to the user and associated candidate or bureau profile.
2. **Authorization:** API routes apply role and ownership checks. Bureau directory operations also check bureau approval and visibility rules. Candidate responses pass through privacy sanitization so contact details are withheld unless the viewer is authorized or consent/mutual-match rules allow access.
3. **Matching:** `/api/candidates` retrieves active profiles, applies viewer and search filters, uses `src\lib\matching.ts` to calculate weighted compatibility and reasons, then returns ranked results to the member portal. The scoring inputs include age, height, religion, community, city, income, marital status, education, and diet; the candidate's preferred gender is a hard directory filter.
4. **Member interactions:** `/api/interests` creates and updates interest states; `/api/shortlist` toggles saved profiles; `/api/preferences` stores member criteria; `/api/messages` persists chat messages and permits chat only for mutually accepted interests. While a conversation is open in a visible tab, the member client polls `/api/messages?messagesOnly=1` every five seconds with an `afterId` cursor to fetch only new messages. Chat is database-backed HTTP polling, not a separate real-time messaging service.
5. **Photos:** the owner upload endpoint validates the file, creates a blurred WebP preview with Sharp, writes the original and preview to private Blob storage, and stores their paths and ordering metadata in `CandidatePhoto`. Image delivery re-checks the viewer's session and access rules before streaming either the original or preview.
6. **Bureau and admin work:** bureau routes handle saved preference presets, managed client profiles, notes, shortlists, and introductions. Admin routes provide paginated governance lists and account creation, profile updates, access suspension, password resets with session revocation, bureau approval, candidate moderation, reports, and audit review. Their business records are stored in the same PostgreSQL database with role-based access enforced by the API.

### Main database records

| Record | Purpose |
| --- | --- |
| `User`, `Session` | Login identity, role/status, password hash, and hashed session token/expiry. |
| `CandidateProfile`, `CandidatePhoto` | Member or bureau-managed profile data and references to private Blob media. |
| `PartnerPreference` | Member matching preferences or bureau search presets. |
| `BureauProfile`, `BureauNote` | Bureau identity/approval and private client pipeline notes. |
| `Interest`, `Shortlist`, `Message` | Introductions, saved candidates, and mutually matched conversations. |
| `Report`, `AuditLog` | User reports/moderation and recorded platform actions. |

### Runtime and deployment notes

- `npm run build` runs `prisma generate` followed by `next build`.
- Dynamic pages and API handlers run server-side; React client components make same-origin API calls.
- The production application and database are colocated in Mumbai (`bom1` / `ap-south-1`) to reduce request latency.
- The service worker caches the offline page, selected icons, and Next.js static assets; it bypasses `/api/*`.
- No external email/SMS delivery, payment processor, or WebSocket service is currently part of the application request path; chat updates use incremental HTTP polling.

# Sutra — Complete Project Status & Handover Guide

> **Last updated:** 2026-12-22
> **Project root:** `D:\Project 1 antigravity`
> **Stack:** Next.js 14.2.35 (App Router) · React 18 · TypeScript · Tailwind CSS 3.4 · Prisma 5.22 · PostgreSQL · PWA · Capacitor 6 (Android wrapper)

---

## 1. High-Level Overview

**Sutra** is a unified matrimonial and matchmaking platform serving three distinct roles from one application and database:

1. **End-User Portal (`/dashboard`)** — Jeevansathi / Shaadi.com-style experience for individuals and families.
2. **Marriage Bureau Dashboard (`/bureau`)** — Upper-level workspace for marriage bureaus / matchmakers to search eligible profiles, save reusable partner-preference presets, manage offline clients, track follow-up pipelines, send introductions, and export branded Biodata PDFs.
3. **Platform Admin Console (`/admin`)** — Governance console for approving marriage bureaus, moderating/verifying profiles, resolving reports, and reviewing audit logs.

```mermaid
flowchart LR
    WEB["Responsive Web & Installable PWA"] --> API["Next.js App Router API Routes"]
    MOB["Capacitor Android Shell (mobile/android)"] --> API
    API --> AUTH["DB-Backed Sessions & RBAC"]
    API --> MATCH["Weighted Matching Engine"]
    API --> PRIV["Privacy & Audit Layer"]
    API --> DB["Prisma ORM (SQLite local / Postgres prod)"]
```

---

## 2. Everything Built So Far

### A. Database Schema & Seed Data
- **Schema:** `prisma/schema.prisma`
  - `User` (`USER` | `BUREAU` | `ADMIN`, `ACTIVE` | `SUSPENDED` | `BANNED`)
  - `Session` (SHA-256 hashed opaque session tokens stored in DB, HTTP-only cookies, 7-day TTL)
  - `BureauProfile` (business details, license #, city/state, `PENDING` | `APPROVED` | `REJECTED`, `planTier`)
  - `CandidateProfile` (basics, education, career, income, family, lifestyle, hobbies, privacy flags: `visibleToBureaus`, `blurPhotos`, `hideContactInfo`, `verificationStatus`, `profileStatus`, `completionScore`, optional `managedByBureauId` for offline clients)
  - `PartnerPreference` (candidate preferences OR bureau-saved reusable presets with `mustHaveReligion` / `mustHaveLocation`)
  - `Interest` (`PENDING` | `ACCEPTED` | `DECLINED` | `WITHDRAWN`, optional `initiatedByBureauId`)
  - `Shortlist` (owned by candidate or bureau)
  - `BureauNote` (private notes + pipeline stage: `SHORTLISTED` → `SHARED` → `FAMILY_INTERESTED` → `MEETING_FIXED` → `FINALIZED` → `CLOSED`)
  - `Message` (1-to-1 messaging unlocked only on mutually accepted match)
  - `Report` (`OPEN` | `RESOLVED` | `DISMISSED`)
  - `AuditLog` (tracks bureau approvals, registrations, offline client creation, introductions, biodata exports, moderation actions, reports)
- **Seed Script:** `prisma/seed.ts`
  - 1 Admin account
  - 2 Marriage Bureaus (`Vivah Connect Bureau` — `APPROVED`; `Kalyanam Heritage Matchmakers` — `PENDING`)
  - 14 realistic Candidate Profiles (`SUT-1001` through `SUT-1014`, including 10 direct users and 4 bureau-managed offline clients; `Zoya Khan` / `SUT-1009` is seeded with `visibleToBureaus: false` to demonstrate opt-out privacy)
  - Partner preferences for demo user (`Aarav Verma`) + 2 saved bureau presets
  - Mutual match (`Aarav ↔ Ananya`) with sample chat messages + 2 pending received interests (including 1 bureau introduction)
  - Shortlist entry, 3 bureau pipeline notes, 1 sample open report, and 3 audit log entries

### B. Core Libraries (`src/lib/`)
- `prisma.ts` — singleton PrismaClient
- `auth.ts` — session creation/destruction/lookup, role redirect helper, non-blocking `logAudit()`
- `matching.ts` — `computeMatchScore()`, `computeCompletionScore()`, `calcAge()`, `formatHeight()`, `formatIncome()`, `safeJsonArray()`
- `privacy.ts` — `sanitizeCandidateForViewer()` (hides phone/email unless owner, managing bureau, admin, mutual match, or public contact opt-in)
- `constants.ts` — shared dropdowns (`RELIGIONS`, `COMMUNITIES`, `CITIES`, `MOTHER_TONGUES`, `EDUCATIONS`, `DIETS`, `MARITAL_STATUSES`, `PIPELINE_STAGES`, `AVATAR_TONES`, `initialsOf()`)

### C. Web Pages (`src/app/`)
| Route | Description |
| :--- | :--- |
| `/` | Landing page with feature overview and 1-click demo launch cards for all 3 roles |
| `/login` | Sign-in and Registration (supports both `USER` and `BUREAU` account creation) |
| `/dashboard` | End-User Portal (Matches, Shortlist, Interests, Messages, Preferences, Profile & Privacy) |
| `/bureau` | Marriage Bureau Dashboard (Candidate Directory with preset scoring, My Clients, Preference Presets, Pipeline & Intros) |
| `/admin` | Platform Admin Console (KPIs, Marriage Bureaus queue, Profiles moderation, Reports queue, Audit Logs) |
| `/offline` | Friendly offline fallback page for the PWA service worker |
| `/manifest.webmanifest` | Dynamic Next.js Web App Manifest (`src/app/manifest.ts`) |

### D. API Routes (`src/app/api/`)
- **Auth:** `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, `/api/auth/me`
- **User / Shared:** `/api/profile` (`GET`, `PATCH`), `/api/preferences` (`GET`, `PUT`, `POST`, `DELETE`), `/api/candidates` (`GET`, `POST`), `/api/candidates/[id]` (`GET`, `DELETE`), `/api/interests` (`GET`, `POST`, `PATCH`), `/api/shortlist` (`POST`), `/api/messages` (`GET`, `POST`), `/api/reports` (`POST`), `/api/audit` (`POST`)
- **Bureau:** `/api/bureau/notes` (`GET`, `PUT`)
- **Admin:** `/api/admin/overview` (`GET`), `/api/admin/bureaus/[id]` (`PATCH`), `/api/admin/candidates/[id]` (`PATCH`), `/api/admin/reports/[id]` (`PATCH`)

### E. Shared UI Components (`src/components/`)
- `PortalHeader.tsx` — role-aware top bar with sign-out
- `AvatarBadge.tsx` — warm gradient initials avatar with photo-blur privacy overlay
- `BiodataModal.tsx` — privacy-aware printable/PDF biodata summary with optional bureau branding and audit logging
- `UserDashboardClient.tsx` — full End-User portal client
- `BureauDashboardClient.tsx` — full Marriage Bureau portal client
- `AdminDashboardClient.tsx` — full Admin Console client
- `PwaManager.tsx` — service worker registration, Android Chrome install prompt banner, iOS Safari *Add to Home Screen* hint

### F. Mobile / Installable App Setup
- **PWA Assets:**
  - `src/app/manifest.ts` (standalone display, portrait orientation, `#be123c` theme, shortcuts to `/dashboard`, `/bureau`, `/admin`)
  - `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/icon-maskable-512.png`, `public/icons/apple-touch-icon.png`
  - `public/sw.js` (caches static assets + `/offline`; never caches `/api/*`)
  - Mobile safe-area insets (`env(safe-area-inset-*)`), `viewportFit: "cover"`, `touch-action: manipulation`, and Apple Web App metadata
- **Capacitor Android Wrapper (`mobile/`):**
  - `mobile/package.json` (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`, `@capacitor/splash-screen`, `@capacitor/status-bar`)
  - `mobile/capacitor.config.ts` (loads `SUTRA_APP_URL`, defaults to `http://10.0.2.2:3000` for Android Emulator)
  - `mobile/www/index.html` (offline fallback splash screen)
  - `mobile/android/` (full generated & synced Android Gradle project)
  - `mobile/README.md` (Android & iOS build instructions)

### G. Local Demo Accounts *(Development Only)*
The local seed script requires `DEMO_SEED_PASSWORD` and refuses to run against non-local databases.
| Role | Email | Status / Notes |
| :--- | :--- | :--- |
| End User | `user@sutra.app` | Aarav Verma (`SUT-1001`) |
| Marriage Bureau | `bureau@sutra.app` | Vivah Connect Bureau (`APPROVED`, manages 4 offline clients) |
| Marriage Bureau | `sharma.matrimony@sutra.app` | Kalyanam Heritage Matchmakers (`PENDING` approval) |
| Platform Admin | `admin@sutra.app` | Meera Nair |

### H. Verification Completed
- Initial production build (`npm run build`) passed across all 22 routes.
- Browser QA verified landing page, `/dashboard`, `/bureau`, and `/admin` flows end-to-end with zero JS console errors.
- CSS fixes applied afterward: wrapped `.card`, `.input`, `.label`, `.btn-primary`, `.btn-secondary` in `@layer components` (`src/app/globals.css`) to fix search-icon overlap & color overrides, and switched tab bars to `flex-wrap` with instant active styling across all three portals.
- TypeScript check (`npx tsc --noEmit`) passed with zero errors after PWA additions.
- Live PWA checks returned `200` on `/manifest.webmanifest`, `/sw.js`, `/icons/icon-192.png`, `/icons/icon-512.png`, and `/offline`.

---

## 3. What Is Currently on Local

| Item | Location / State |
| :--- | :--- |
| Web app source code | `D:\Project 1 antigravity` |
| Capacitor mobile wrapper & Android project | `D:\Project 1 antigravity\mobile` & `mobile\android` |
| Database | Local SQLite file `D:\Project 1 antigravity\prisma\dev.db` |
| Environment variables | `D:\Project 1 antigravity\.env` (`DATABASE_URL`, local dev `SESSION_SECRET`) |
| Running dev server | `http://localhost:3000` (`npm run dev -- -p 3000`, daemon) |
| Node / npm | Node `v20.17.0`, npm `10.8.2` |
| Java JDK / Android SDK | **Not installed locally** (required to compile `.apk`/`.aab`) |
| Project docs | `README.md`, `PROJECT_STATUS.md` (this file) |

> **Important:** Because everything runs on `localhost` with SQLite, data is stored only on this PC and the site is **not yet accessible from external phones or users**.

---

## 4. What Needs to Be Hosted / Provisioned for Production

| Component | Purpose | Recommended Options |
| :--- | :--- | :--- |
| **Web App Hosting (HTTPS)** | Serves Next.js app + APIs + PWA manifest/service worker over HTTPS (required for real mobile PWA installation & Capacitor production builds) | Vercel, Railway, Render, Fly.io, or AWS/GCP/DO VPS |
| **Production Database** | Replace local SQLite (`dev.db`) with persistent managed SQL DB | PostgreSQL (Supabase, Neon, Railway Postgres, AWS RDS) |
| **Object / File Storage** | Store real candidate profile photos & bureau/ID KYC documents (never store uploads on ephemeral app server disk) | Cloudflare R2, AWS S3, or Supabase Storage |
| **Domain + SSL** | Custom domain (`https://yourdomain.com`) with automatic HTTPS | Cloudflare / host-managed TLS |
| **Email Service** | Verification emails, password resets, interest/match notifications | Resend, Postmark, AWS SES |
| **SMS / OTP Provider** | Phone number OTP verification (key trust feature for matchmaking) | MSG91, Twilio |
| **Payment Gateway** | Subscriptions / plans for users and marriage bureaus | Razorpay (India) or Stripe |
| **App Distribution** | Native mobile app publishing | Google Play Console (Android `.aab`), Apple Developer Program (iOS `.ipa`, requires macOS/Xcode) |
| **Environment Secrets** | Production `DATABASE_URL`, strong random `SESSION_SECRET`, storage/email/SMS/payment keys | Hosting provider secret manager (never commit `.env`) |

---

## 5. Pending Items Checklist

### Immediate Follow-Ups
- [ ] Set `D:\Project 1 antigravity` as the active workspace in your IDE.
- [ ] Re-verify `/dashboard`, `/bureau`, and `/admin` visually in the browser after the `@layer components` and tab-wrapping CSS fixes.
- [ ] Stop the dev server briefly and run a full `npm run build` (needed because running `next dev` locks Prisma's Windows query engine DLL during `prisma generate`).

### Mobile App Packaging
- [ ] Install **Android Studio** (bundles Java JDK 17+ and Android SDK).
- [ ] Host the web app over HTTPS, then set `SUTRA_APP_URL` in `mobile/capacitor.config.ts`.
- [ ] Replace Capacitor's default Android launcher icons/splash in `mobile/android/app/src/main/res/` with Sutra icons from `public/icons/`.
- [ ] Tighten `allowNavigation: ["*"]` in `mobile/capacitor.config.ts` to your production domain only.
- [ ] Run `npx cap sync android` and compile `.apk` (direct install) / `.aab` (Play Store) via Android Studio.
- [ ] *(Optional)* On macOS with Xcode, run `npx cap add ios` and configure App Store signing.

### Remaining Product Features (MVP Gaps)
- [ ] **Real photo uploads** (candidate portraits + gallery + admin photo moderation queue).
- [ ] **Edit & delete UI for bureau-managed offline clients** (create works; `DELETE` API exists, `PATCH` and UI actions still needed).
- [ ] **Multi-step onboarding wizard** for newly registered candidates (personal, education, career, family, lifestyle, partner preferences).
- [ ] **Real-time messaging** (WebSockets / SSE / polling + unread message badges).
- [ ] **Forgot password / reset flow** & session revoke/device management.
- [ ] **Notifications center** (in-app + email/SMS/WhatsApp hooks for interests, matches, intros, and bureau approvals).
- [ ] **Admin master-data manager** (move hardcoded lists in `src/lib/constants.ts`—religions, communities, cities, educations—into DB tables editable from `/admin`).
- [ ] **Public shareable biodata link** with expiry/revoke toggle (complementing print/PDF).
- [ ] **Contact-reveal consent flow** for approved bureaus (audit-logged request & user accept/decline).
- [ ] **Pagination & sorting** on large directory/admin tables (currently loads full matching lists).

### Production Hardening & Monetization
- [ ] **Upgrade `next`** from `14.2.21` to a patched version (npm install flagged a security advisory on `14.2.21`).
- [ ] **Upgrade `prisma` / `@prisma/client`** only after verifying compatibility (currently stable on `5.22.0`).
- [ ] **Switch Prisma datasource from SQLite to PostgreSQL** and add proper Prisma migrations (`prisma migrate`).
- [ ] **Security checks:** strong random `SESSION_SECRET`, rate limiting on auth & API routes, CSRF/origin checks if adding external clients, input sanitization, remove or gate 1-click demo login cards behind an env flag in production (`NEXT_PUBLIC_DEMO_MODE`).
- [ ] **Payments & subscription enforcement:** integrate Razorpay/Stripe and gate features based on `planTier` (currently demo/unlocked mode).
- [ ] **Real verification & KYC:** phone OTP, email verification tokens, ID/selfie and bureau license document review.
- [ ] **Observability & backups:** error monitoring (e.g., Sentry), structured logs, automated DB backups.
- [ ] **Automated testing:** unit tests (matching score, privacy sanitizer), API integration tests, and Playwright E2E tests.

---

## 6. Recommended Next Steps (In Order)

1. **Verify UI fixes & close MVP UX gaps** — test the updated `/dashboard`, `/bureau`, `/admin` tabs & search inputs; add Edit/Delete UI for bureau offline clients and a guided onboarding wizard for new users.
2. **Add real photo uploads + PostgreSQL prep** — wire cloud object storage (R2/S3/Supabase Storage) and switch Prisma datasource to PostgreSQL (keeping SQLite only if needed via a separate dev schema).
3. **Security upgrade & production gating** — upgrade `next` to a patched release, gate demo 1-click login cards behind `NEXT_PUBLIC_DEMO_MODE`, and add rate limiting + strong secrets.
4. **Deploy to HTTPS host** — deploy Next.js + managed Postgres + object storage so the **PWA is immediately installable on any Android/iOS phone**.
5. **Compile native Android APK / Play Store AAB** — install Android Studio, update `SUTRA_APP_URL` and Android launcher icons, run `npx cap sync android`, and build the APK/AAB.
6. **Add monetization & live comms** — real-time chat, OTP/email verification, notifications, and Razorpay/Stripe subscription billing.

---

## 7. Quick Command Reference

### Web App (`D:\Project 1 antigravity`)
```powershell
npm install            # Install dependencies
npm run db:setup       # Generate Prisma client, push schema, seed demo data
npm run dev            # Start local dev server (http://localhost:3000)
npx tsc --noEmit       # TypeScript check (safe while dev server is running)
npm run build          # Full production build (stop dev server first on Windows)
```

### Mobile Wrapper (`D:\Project 1 antigravity\mobile`)
```powershell
npm install
$env:SUTRA_APP_URL="https://your-deployed-sutra-url.com"
npx cap sync android
npx cap open android   # Opens project in Android Studio to build APK / AAB
```

### Related Docs
- `README.md` — concise setup and demo login reference
- `mobile/README.md` — Android & iOS packaging steps

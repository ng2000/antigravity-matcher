# Project status

Last updated 24 December 2026.

Sutra version 2 is live at https://sutra-matchmaking-platform.vercel.app. All 23 packages of the redesign are built. How each part works is in [USER_GUIDE.md](USER_GUIDE.md).

## What the owner needs to do

**Before inviting real members**

1. Remove the 100 demonstration members ([how](OPERATIONS.md#demonstration-members)).
2. Set the operator name, city, grievance officer and support email ([settings](OPERATIONS.md#settings-and-secrets)). Indian matrimonial sites must name a grievance officer.
3. Have a lawyer read `/privacy`, `/terms` and `/safety`. They are drafts.
4. Set up Resend so password resets go by email. Until then, staff handle each request in the admin portal.
5. Decide who works through the review queue, reports and support requests every day.
6. Start taking [backups](OPERATIONS.md#backups).
7. Try sign-up, photos, chat and notifications on a real Android phone and a real iPhone.

**Before charging money:** move from Vercel's free plan to Pro.

**When convenient:** disconnect and delete the older US photo store, and delete the unused `SESSION_SECRET`.

## Known issues

- **Rare stall.** On the live site, a request now and then waits 10 to 20 seconds and then succeeds. The database shows no slow queries and the server logs no error. The cause is not known. Slow steps are now logged (`[slow]` and `[page]` in the runtime logs) so the next one can be traced.
- Deleting a photo cannot be undone.
- Real delivery of notifications to a phone has not been tested; everything up to the outgoing request has.
- Tapping a notification while Sutra is already open brings it to the front but does not move to Interests or Chats.
- Members with no phone number on their profile cannot recover a forgotten password until Resend is set up.

## Not built

- Checking an email address, phone number or identity document
- Paid plans and payments
- Emails about interests and messages (phone notifications exist)
- Other languages; the app is in English
- App store listings

# Sutra user guide

How to use every part of the app. Names in **bold** are the labels on screen.

Other documents: [README](README.md), [AGENTS](AGENTS.md), [OPERATIONS](OPERATIONS.md), [ARCHITECTURE](ARCHITECTURE.md), [PROJECT_STATUS](PROJECT_STATUS.md).

## 1. Pages and portals

| Address | What it is | For | Sign-in |
|---|---|---|---|
| `/` | Home page. A signed-in person goes straight to their portal | Visitors | No |
| `/login` | **Sign in** | Everyone | No |
| `/login?mode=register` | **Create a profile** | New members | No |
| `/login?mode=register&as=bureau` | **Register your bureau** | New bureaus | No |
| `/forgot-password`, `/reset-password` | Password recovery | Everyone | No |
| `/dashboard` | Member portal | Members | Yes |
| `/bureau` | Bureau workspace | Marriage bureaus | Yes |
| `/admin` | Administrator console | Administrators | Yes |
| `/contact` | **Contact Sutra** form | Everyone | No |
| `/safety`, `/privacy`, `/terms` | Safety advice, privacy policy, terms | Everyone | No |
| `/offline` | Shown when there is no connection | Everyone | No |

- Sign-in sends each account to its own portal. Opening another role's portal sends you back to yours.
- A portal link opened while signed out returns to that link after sign-in.

| Account | Who can create it |
|---|---|
| Member | The person or family (sign-up), or an administrator |
| Bureau | The bureau (sign-up), or an administrator. Both start **Waiting for review** |
| Administrator | An existing administrator, under **Accounts** |
| Bureau client | A bureau. It is a profile with no sign-in |

## 2. Members

### Sign-up (nine steps)

| Step | Screen | What is asked |
|---|---|---|
| 1 | **Who is this profile for?** | Myself, My son, My daughter, My brother, My sister, A relative, A friend. **Bride or groom?** if the choice does not say |
| 2 | Name | **Full name**, date of birth (bride 18 or older, groom 21 or older) |
| 3 | **Your email and password** | **Your own name** (if for someone else), email, password, accept terms. **Create account and continue** (the account exists from here) |
| 4 | **Religion and community** | Religion, community, mother tongue |
| 5 | Birth details | **Yes, I know the time** / **Only roughly** / **No, I do not know it** / **We do not use horoscopes**, then place of birth. Some religions are first asked whether the family uses horoscopes |
| 6 | Basics | Marital status, children (if married before), height, diet |
| 7 | **Home, education and work** | City, education, work |
| 8 | **Add a photo** | Photos, who can see them, phone. **Skip for now** is allowed |
| 9 | **Check the profile** | Review, then **Show my profile** (worded for the person) and **One last choice**: may approved bureaus see it? |

- **Needed before a profile goes live:** steps 1 to 7 and the bureau answer. A relative also needs their own name. Community is required only where the religion has a community list (**Prefer not to say** counts).
- **Optional:** photo, phone, about, family, drinking, smoking, college, company, income, interests, gotra.
- Answers save as you go. **Save and finish later** keeps them, and the profile stays hidden until it is finished.
- A mistyped sign-in email can be corrected with **Change** on step 4, or later with **Change email**.
- A new profile starts with contact details hidden, the horoscope private and the first photo blurred.
- Some older accounts see **Please check these details** first (**Confirm and continue**, or **Remind me later**).

### Horoscope and guna milan

- With a birth date, place and time, the app works out rashi, nakshatra and manglik. Nobody types them. Edit birth details under **You**.
- Missing or rough details may leave some values blank. The app may ask **Do you know the birth star?** or offer **Narrow it down**.
- Sharing is off until you choose **Share it** or turn on **Share the horoscope**.
- Others then see rashi, nakshatra, manglik and gotra. Birth time and place are shown only after a match.
- **Guna milan** appears only between a bride and a groom who **both** share and both have rashi and nakshatra. 18 or more is traditionally compatible.

### Photos

- Up to 6. JPEG, PNG or WebP. Files over 40 MB are refused; large ones are shrunk. The first is the cover. **Make cover** and **Delete** are in each photo's menu.
- **Who can see the photos?** **All members** or **Blurred until a match** (also the **Blur photos until a match** switch).
- Location data is removed on upload.

### Tabs

| Tab | What you do there |
|---|---|
| **Matches** | Browse, search, filter, send interests |
| **Interests** | **Received**, **Sent**, **Accepted**, and who viewed your profile (last 30 days) |
| **Chats** | Message people you matched with |
| **Saved** | Bookmarked profiles. Only you can see them |
| **You** | **Profile** (edit, photos, **Partner preferences**) and **Settings**. **See what others see** and **Biodata** are at the top |

**Matches**

- Two views: **List** and **One at a time** (swipe). Phones start with one at a time. Your choice is remembered.
- In the swipe view: right is **Interested** (or **Accept**), left is **Not for me** (or **Decline**). Arrow keys work too.
- Sort by **Best fit** or **Newest**. People who sent you an interest come first under Best fit.
- Search by name, profession, city or profile ID. Search also finds people you passed or already answered.
- **Filters:** city, religion, community, mother tongue, marital status, diet, age, height, education, yearly income, manglik, **Reviewed profiles only**, **Only profiles with photos**, **Active in the last week**. Then **Show profiles**.
- **Not for me** hides a profile. Bring them all back with **You > Settings > Bring back passed profiles**.

**Partner preferences**

- The age range (and bride or groom) decides who you see. Other choices only rank people.
- **Religion is essential** and **City is essential** hide everyone who does not fit, except people who sent you an interest. Search still finds them.
- Options: age, height, religion, communities, cities, marital status, education, diet, minimum income. **Save preferences**.

### The life of an interest

| Action | How | What happens | What the other side sees |
|---|---|---|---|
| Send | **Send interest** (with **Undo**) | Waits for a reply | It under **Received** |
| Withdraw | **Withdraw interest** / **Withdraw** | Stays under **Sent** as **Withdrawn**. You may send again | It disappears from their Received |
| Accept | **Accept** (asks to confirm, except on the **Received** list) | Match | A match notice; it moves to **Accepted** |
| Decline | **Decline** (with **Undo**) | Listed under **Declined by you**; **Accept after all** stays open | **Not a match** only. They cannot send again |
| Both send | | Match at once | Match |
| End a match | **End this match** (chat menu, profile or Accepted) | Chat closes, contact details lock again | If the first sender ends it: withdrawn. If the receiver ends it: the sender sees **Not a match** |

A hidden or restricted (suspended) profile can browse but cannot send or accept interests.

### After a match

- Both see each other's phone, email, exact date of birth and clear photos. **Accepted** offers Call, WhatsApp and Email.
- Chat opens. The chat menu has **View profile**, **Call**, **Safety advice**, **End this match**, **Report**, **Block**.
- If someone else made the profile, their name and relation are shown as the contact person.
- If a bureau represents the person, there is no chat. Call or email the bureau or the client's contact.
- Before a match, others see your age, not your date of birth. Turning off **Hide contact details until a match** shows your phone and email to every member.

### Badge, biodata, safety

- **Reviewed by Sutra** means the team read the profile and looked at its photos. It is not an identity, income or marital-status check.
- Changing name, bride or groom, date of birth, marital status, religion, community, education, work, company, income or about, or adding a photo, sends a reviewed profile back for review.
- **Biodata:** your own from **You**; another person's only after a match. **Print or save** (choose "Save as PDF"). **Include phone and email** can be turned off on your own.
- **Report** (on a profile or chat): Fake or misleading profile, Inappropriate photos or messages, Asking for money, Already married, Under legal marriage age, Something else. From a chat you can include the last 20 messages. **Also block this person** is offered. The person is not told who reported.
- **Block:** neither side sees the other; any match or open interest ends and saved entries are removed. Undo under **You > Settings > Blocked people**. Unblocking does not restore the match.

### Settings (under You)

| Setting | Effect |
|---|---|
| **Show this profile** | Off hides you from everyone, including matches. Nothing is deleted |
| **Blur photos until a match**, **Hide contact details until a match** | Privacy |
| **Share the horoscope** | Horoscope and guna milan |
| **Let approved marriage bureaus see this profile** | Bureaus see profile and photos, not phone or email |
| **Appearance** | Automatic, Light, Dark |
| **Notifications on this phone** | Alerts for a new interest, match or message. No names. Message alerts at most once in 10 minutes. Shown only where the browser supports it |
| **Change email**, **Change password** | Need the current password. A password change signs out other devices |
| **Sign out other devices**, **Sign out** | Sessions |
| **Delete account** | Needs the password. Permanently removes profile, photos, matches and messages. Open reports are copied into the activity log first |

**Install on a phone:** use the **Add Sutra to your home screen** card and **Install**. On iPhone Safari: Share, then **Add to Home Screen** (needed for notifications).

### Forgotten password

**Forgot your password?** on the sign-in page. It works one of two ways, depending on whether email is set up (see [OPERATIONS](OPERATIONS.md)):

- **Email set up:** **Email me a reset link**. It works once, for one hour, and signs out all devices.
- **Email not set up:** enter email, date of birth and an optional phone, then **Send request**. An administrator calls the number **on the profile**, then sets a new password. With no phone on a member profile, it cannot be reset.

## 3. Marriage bureaus

**Register:** **Bureau name**, **Your full name**, **City**, **State**, **Business phone**, **Registration number (optional)**, email, password, terms. An administrator then approves it.

| Before approval | After approval |
|---|---|
| Add and edit clients, photos, business details | Everything |
| Clients are not shown to members | Clients are shown to members |
| No directory, no **Find matches**, no introductions, cannot accept interests | All open |

A rejected bureau has no directory, and its clients are hidden from members.

| Tab | Use |
|---|---|
| **Directory** | Members and other bureaus' clients who allow bureaus. Search, **Filters**, **Saved only**, **Include my clients**, rank by a brief, save, note, **Introduce** |
| **Clients** | **Add a client**, **Edit**, **Pause** / **Show again** (hide or show to members), **What they are looking for**, **Find matches**, delete |
| **Intros** | **For your clients** (**Accept** / **Decline**, later **Reconsider**) and **Sent by you** (**Withdraw**) |
| **Follow-ups** | Private notes by stage |
| **Bureau** | **Bureau name**, registration number, city, state, phone, contact email, about. Account settings |

- **Clients** need the same required answers as a member, plus a tick that the client knows and agrees. Add photos after saving. With no phone or email of their own, the bureau's are used. You answer interests for them.
- **Briefs** (**New brief**): a saved set of preferences, optionally for one client. They rank the directory. **Religion matters most** and **City matters most** push misfits lower; they do not hide them.
- **Introduce:** pick a client of the other gender, add an optional message, **Send introduction**. The other side sees the bureau's name. If they had already asked, it matches at once.
- **Contact details** of the other side appear only after both accept.
- **Follow-up stages:** Shortlisted, Biodata shared, Family interested, Meeting fixed, Match fixed, Closed. At **Match fixed** the app offers to hide the client from members.
- **Biodata:** for your own clients, and for people matched with them. **Report** is on other people's profiles.
- **Delete account** removes the bureau, its client profiles, photos, notes and introductions.

## 4. Administrators

| Tab | What it does |
|---|---|
| **Overview** | Counts (profiles, bureaus, interests, matches), **Needs your attention**, **Activity log**, your account settings |
| **Reports** | Filter Open / Resolved / Dismissed. Shows details, any messages sent with it, earlier reports. **Open profile**, **Decide** |
| **Profiles** | Search by name, profile ID or city. Queues: Waiting for review (oldest first), Flagged, Suspended, Reviewed, All |
| **Bureaus** | **Approve**, **Reject**, **Remove access** |
| **Accounts** | **Create account**, **Profile**, **Account** (edit), key icon (**Set a new password**) |
| **Requests** | Password reset requests and contact messages from signed-out visitors |

**Reviewing a profile**

- Press **Review**, check photos and details, then **Mark reviewed** or **Flag**.
- **Flag only marks the profile. It stays visible.** To remove it, use **Hide profile from members** (and **Restore** to undo).
- A suspended member can still sign in and browse, but cannot send or accept interests, chat or change visibility.
- **Edit details** changes fields. A member's privacy choices are shown but only the member can change them.

**Reports:** **Decide** > **No action** or **Suspend profile**, with an optional note. A report never suspends anyone by itself.

**Bureaus:** check who they are before approving. An approved bureau sees every member who allows bureaus.

**Accounts**

- Types: Member, Bureau, Administrator. **Generate** and **Copy** help with the first password; share it securely.
- A member made here completes sign-up steps at first sign-in.
- **Blocked from signing in** signs the person out everywhere and hides their profile (for a bureau, its clients). You cannot block your own account.
- The app has no button for an administrator to delete an account.

**Password reset checks**

1. Call **only the number on the member's profile**. An email, date of birth or number typed in the request proves nothing.
2. No phone on the profile: do not reset.
3. Tick **Confirmed by a call to the number on the profile**, set the password, tell them to change it.
4. For bureau and administrator accounts, confirm who is asking, then use **Accounts**.
5. **Close** other requests with a short note. Closing never changes the account.

**Activity log** records administrator actions, reports, bureau actions, photo changes, biodata exports, account deletions and more.

### Daily routine

1. **Requests:** return calls, reset or close (members were told it usually takes a day).
2. **Reports:** decide every open one.
3. **Profiles:** work the waiting queue from the top.
4. **Bureaus:** approve or reject the waiting ones.
5. Glance at the **Activity log** for anything unexpected.

## 5. Limits

| Item | Limit |
|---|---|
| Age | Bride 18+, groom 21+ |
| Password; stay signed in | 8 to 72 characters; 180 days |
| Photos per profile | 6; up to 40 MB to pick, 4 MB after shrinking |
| New accounts | 10 per hour per network |
| Sign-in attempts | 8 per 15 minutes per email and network; 60 per network |
| Reset emails | 3 per hour per email; 10 per network |
| Contact or reset requests | 5 per hour per network; 3 per day per email or phone |
| Current-password checks | 5 per 15 minutes |
| Interests sent; entries under **Interests** on a profile | 60 per day; 30 |
| Chat | 1,000 characters per message; 40 messages per minute |
| Reports | 20 per day; details 1,000 characters |
| Text lengths | Introduction message 400; About 1,500; contact form message 2,000 |
| Searches with text | 90 per 10 minutes |
| Bureau clients added | 30 per day |
| Follow-up note; bureau description; admin notes | 1,000; 2,000; 500 characters |
| Page sizes | Matches 24, chat 50 messages, admin lists 25, open requests 100 |

import type { Metadata } from "next";
import { ContactLine, DocumentPage } from "@/components/site/SiteFrame";
import { APP_URL } from "@/lib/branding";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: `${APP_URL}/privacy` } };

export default function PrivacyPage() {
  return (
    <DocumentPage title="Privacy policy" updated="24 December 2026">
      <p>This policy explains what Sutra collects, who can see it, and how you stay in control of it.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Account details: name, email address and a protected (hashed) password.</li>
        <li>Profile details you enter: date of birth, religion, community, location, education, work, income, family, lifestyle, preferences and photos. Some of this is sensitive, and you choose to share it so that suitable people can find you.</li>
        <li>Activity: interests, saved and passed profiles, messages, blocks and reports.</li>
        <li>Technical records needed for security, such as sign-in sessions and IP addresses used to limit repeated attempts.</li>
        <li>A phone which turns notifications on is remembered, so that short alerts with no names can be sent to it. Turning them off or signing out removes it.</li>
      </ul>
      <h2>Who can see it</h2>
      <ul>
        <li>Signed-in members see your profile while it is visible. They see your age, not your date of birth.</li>
        <li>Your phone number and email are hidden until you and another member accept each other, unless you turn that protection off.</li>
        <li>Marriage bureaus approved by our team can see your profile only while “Let verified marriage bureaus find me” is on.</li>
        <li>Our administrators can access profiles and reports to review accounts, resolve complaints and keep members safe.</li>
      </ul>
      <p>We don&apos;t sell your data or show third-party advertising.</p>
      <h2>Where it is kept</h2>
      <p>Profiles and messages are stored in a managed database in Mumbai. Photos are kept in private storage and are served only to people allowed to see them. Location data is removed from photos when you upload them. Hosting, database, storage and email providers process data on our behalf.</p>
      <h2>How long we keep it</h2>
      <p>We keep your data while your account exists. Deleting your account in Settings permanently removes your profile, photos, matches and messages. Limited security and moderation records may be kept where the law or member safety requires it.</p>
      <h2>Your choices</h2>
      <p>You can view and correct your profile, hide it, change privacy settings or delete your account at any time. You may also ask for a copy of your data, withdraw consent or raise a grievance.</p>
      <h2>Contact</h2>
      <p>For privacy questions or grievances, <ContactLine />.</p>
    </DocumentPage>
  );
}

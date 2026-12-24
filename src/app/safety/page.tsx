import type { Metadata } from "next";
import { ContactLine, DocumentPage } from "@/components/site/SiteFrame";
import { APP_URL, LEGAL_UPDATED } from "@/lib/branding";

export const metadata: Metadata = { title: "Safety advice", alternates: { canonical: `${APP_URL}/safety` } };

export default function SafetyPage() {
  return (
    <DocumentPage title="Safety advice" updated={LEGAL_UPDATED}>
      <h2>Before you share your number</h2>
      <ul>
        <li>Talk in Sutra first. Accepting an interest shares the contact details on your profile, so accept only when you&apos;re comfortable with that.</li>
        <li>Suggest a video call. Someone who always has a reason to avoid one may not be who they say.</li>
      </ul>
      <h2>Never send money</h2>
      <p>Not for travel, customs, a medical emergency or an investment. Requests for money are the most common sign of matrimonial fraud. Don&apos;t share OTPs, bank details or identity documents either.</p>
      <h2>Meeting in person</h2>
      <ul>
        <li>Meet in a public place, in daytime, and arrange your own travel.</li>
        <li>Tell a friend or relative where you&apos;ll be. Bringing family along is perfectly normal.</li>
      </ul>
      <h2>Check what matters</h2>
      <p>Before families commit, verify employment, education, address and marital status independently. A genuine match will understand.</p>
      <h2>If something feels wrong</h2>
      <p>Open the profile or chat and choose Report or Block. To reach us, <ContactLine />. For financial or online fraud in India, call 1930 or report it at cybercrime.gov.in. In an emergency, call 112. The women&apos;s helpline is 181.</p>
    </DocumentPage>
  );
}

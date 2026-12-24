import type { Metadata } from "next";
import { ContactLine, DocumentPage } from "@/components/site/SiteFrame";
import { APP_URL, LEGAL_UPDATED } from "@/lib/branding";

export const metadata: Metadata = { title: "Terms of use", alternates: { canonical: `${APP_URL}/terms` } };

export default function TermsPage() {
  return (
    <DocumentPage title="Terms of use" updated={LEGAL_UPDATED}>
      <h2>What Sutra is for</h2>
      <p>Sutra is a matrimonial service. It is only for people who want to marry, and for family members or marriage bureaus acting with their consent. It is not a dating service.</p>
      <h2>Who can join</h2>
      <ul>
        <li>Brides must be at least 18 and grooms at least 21, and legally free to marry.</li>
        <li>If you create a profile for someone else, they must know about it and agree.</li>
        <li>One person may have one profile, and the details must be true and current.</li>
      </ul>
      <h2>How to behave</h2>
      <ul>
        <li>Don&apos;t harass, threaten, deceive or impersonate anyone.</li>
        <li>Don&apos;t ask members for money or send commercial messages.</li>
        <li>Don&apos;t demand dowry. Giving, taking or demanding dowry is an offence in India.</li>
        <li>Don&apos;t copy or share another member&apos;s photos, contact details or messages without their permission.</li>
      </ul>
      <h2>Marriage bureaus</h2>
      <p>Bureaus are reviewed before they get access to the directory. They must have each client&apos;s consent, keep details accurate, and use member information only to arrange introductions on Sutra.</p>
      <h2>What we check, and what we can&apos;t</h2>
      <p>“Reviewed by Sutra” means our team has looked over the profile. It is not a background check or a guarantee of identity, income, character or marital status. Please make your own enquiries before making any decision.</p>
      <h2>Ending an account</h2>
      <p>You can delete your account at any time in Settings. We may hide, suspend or remove accounts that break these terms or put others at risk.</p>
      <h2>Our responsibility</h2>
      <p>Sutra helps people meet and doesn&apos;t arrange or guarantee marriages. To the extent the law allows, we aren&apos;t responsible for the conduct of members or bureaus. These terms are governed by the laws of India.</p>
      <h2>Place names</h2>
      <p>Place names and coordinates come from GeoNames (<a href="https://www.geonames.org" className="link">geonames.org</a>), used under the Creative Commons Attribution 4.0 licence.</p>
      <h2>Contact</h2>
      <p>For questions or complaints, <ContactLine />.</p>
    </DocumentPage>
  );
}

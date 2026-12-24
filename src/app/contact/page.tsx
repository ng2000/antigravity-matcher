import type { Metadata } from "next";
import { ContactForm } from "@/components/site/AuthForm";
import { DocumentPage } from "@/components/site/SiteFrame";
import { APP_URL, GRIEVANCE_OFFICER, OPERATOR_CITY, OPERATOR_NAME, SUPPORT_EMAIL } from "@/lib/branding";

export const metadata: Metadata = { title: "Contact Sutra", alternates: { canonical: `${APP_URL}/contact` } };

export default function ContactPage() {
  const operator = [["Run by", OPERATOR_NAME], ["City", OPERATOR_CITY], ["Grievance officer", GRIEVANCE_OFFICER]].filter(([, value]) => value);
  return (
    <DocumentPage title="Contact Sutra">
      <p>Write to us here. We reply on the phone number or email you give.{SUPPORT_EMAIL && <> You can also write to <a className="link" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</>}</p>
      <div className="max-w-md">
        <ContactForm />
      </div>
      {operator.length > 0 && (
        <dl className="pt-5">
          {operator.map(([label, value]) => (
            <div key={label} className="flex gap-2"><dt className="font-semibold">{label}:</dt><dd>{value}</dd></div>
          ))}
        </dl>
      )}
    </DocumentPage>
  );
}

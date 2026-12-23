import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "@/components/site/AuthForm";
import { AuthFrame } from "@/components/site/AuthFrame";
import { SUPPORT_EMAIL } from "@/lib/branding";
import { emailConfigured } from "@/lib/email";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <AuthFrame>
      <h1 className="font-serif text-4xl">Reset your password</h1>
      {emailConfigured() ? (
        <ForgotForm />
      ) : (
        <p className="mt-4 text-lg leading-relaxed text-stone-700">
          Our team resets passwords by hand for now. {SUPPORT_EMAIL ? <>Write to <a className="link" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from the email address on your account.</> : "Contact Sutra support from the email address on your account."}
        </p>
      )}
      <p className="mt-6"><Link className="link" href="/login">Back to sign in</Link></p>
    </AuthFrame>
  );
}

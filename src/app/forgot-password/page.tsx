import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm, ResetRequestForm } from "@/components/site/AuthForm";
import { AuthFrame } from "@/components/site/AuthFrame";
import { emailConfigured } from "@/lib/email";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <AuthFrame>
      <h1 className="font-serif text-4xl">Reset your password</h1>
      {emailConfigured() ? <ForgotForm /> : <ResetRequestForm />}
      <p className="mt-6"><Link className="link" href="/login">Back to sign in</Link></p>
    </AuthFrame>
  );
}

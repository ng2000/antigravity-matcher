import type { Metadata } from "next";
import { ResetForm } from "@/components/site/AuthForm";
import { AuthFrame } from "@/components/site/AuthFrame";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default function ResetPasswordPage() {
  return <AuthFrame><h1 className="font-serif text-4xl">Choose a new password</h1><ResetForm /></AuthFrame>;
}

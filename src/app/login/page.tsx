import type { Metadata } from "next";
import { AuthForm } from "@/components/site/AuthForm";
import { AuthFrame } from "@/components/site/AuthFrame";

export const metadata: Metadata = { title: "Sign in or create a profile" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string; as?: string }> }) {
  const { mode, as } = await searchParams;
  const initial = mode !== "register" ? "login" : as === "bureau" ? "bureau" : "register";
  return <AuthFrame><AuthForm key={initial} initialMode={initial} /></AuthFrame>;
}

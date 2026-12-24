import type { Metadata } from "next";
import { AuthForm } from "@/components/site/AuthForm";
import { AuthFrame } from "@/components/site/AuthFrame";
import { APP_URL } from "@/lib/branding";

type Props = { searchParams: Promise<{ mode?: string; as?: string }> };

const modeOf = ({ mode, as }: { mode?: string; as?: string }) => (mode !== "register" ? "login" : as === "bureau" ? "bureau" : "register");

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const mode = modeOf(await searchParams);
  const path = { login: "/login", register: "/login?mode=register", bureau: "/login?mode=register&as=bureau" }[mode];
  return { title: { login: "Sign in", register: "Create a profile", bureau: "Register your bureau" }[mode], alternates: { canonical: `${APP_URL}${path}` } };
}

export default async function LoginPage({ searchParams }: Props) {
  const initial = modeOf(await searchParams);
  return <AuthFrame><AuthForm key={initial} initialMode={initial} /></AuthFrame>;
}

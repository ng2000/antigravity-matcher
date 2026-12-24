import type { Metadata } from "next";
import { AuthForm } from "@/components/site/AuthForm";
import { AuthFrame } from "@/components/site/AuthFrame";

type Props = { searchParams: Promise<{ mode?: string; as?: string }> };

const modeOf = ({ mode, as }: { mode?: string; as?: string }) => (mode !== "register" ? "login" : as === "bureau" ? "bureau" : "register");

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return { title: { login: "Sign in", register: "Create a profile", bureau: "Register your bureau" }[modeOf(await searchParams)] };
}

export default async function LoginPage({ searchParams }: Props) {
  const initial = modeOf(await searchParams);
  return <AuthFrame><AuthForm key={initial} initialMode={initial} /></AuthFrame>;
}

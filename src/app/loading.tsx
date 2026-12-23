import { LogoMark } from "@/components/ui/Logo";

export default function Loading() {
  return (
    <main role="status" className="flex min-h-dvh items-center justify-center">
      <LogoMark className="h-14 w-14 animate-pulse" />
      <span className="sr-only">Loading</span>
    </main>
  );
}

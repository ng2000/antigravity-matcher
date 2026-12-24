import { LogoMark } from "@/components/ui/Logo";

export default function Loading() {
  return (
    <main role="status" className="flex min-h-dvh flex-col items-center justify-center gap-3">
      <LogoMark className="h-14 w-14 animate-pulse" />
      <span className="sr-only motion-reduce:not-sr-only">Loading</span>
    </main>
  );
}

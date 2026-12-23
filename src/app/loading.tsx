import { Loader2 } from "lucide-react";
import { APP_NAME } from "@/lib/branding";

export default function Loading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#faf7f5]">
      <div role="status" aria-live="polite" className="flex items-center gap-3 text-sm font-medium text-stone-600">
        <Loader2 className="h-5 w-5 animate-spin text-brand-700" />
        Loading {APP_NAME}...
      </div>
    </main>
  );
}

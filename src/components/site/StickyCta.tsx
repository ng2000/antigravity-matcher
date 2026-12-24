"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** A slim bar on phones, shown once the button it repeats has scrolled off the top. */
export function StickyCta({ after }: { after: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const target = document.getElementById(after);
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setShown(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(target);
    return () => observer.disconnect();
  }, [after]);
  if (!shown) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-surface px-5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden">
      <Link href="/login?mode=register" className="flex min-h-[48px] items-center justify-center rounded-xl bg-marigold text-base font-semibold text-plum-deep">Create a profile</Link>
    </div>
  );
}

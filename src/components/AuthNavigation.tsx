"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";

type AuthDestination = "login" | "register";

export function AuthNavigation() {
  const [pending, setPending] = useState<AuthDestination | null>(null);

  function handleNavigation(
    event: React.MouseEvent<HTMLAnchorElement>,
    destination: AuthDestination
  ) {
    if (pending) {
      event.preventDefault();
      return;
    }

    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    setPending(destination);
  }

  return (
    <div className="flex items-center gap-3">
      <Link
        href="/login"
        onClick={(event) => handleNavigation(event, "login")}
        aria-busy={pending === "login"}
        className="btn-secondary py-2 text-xs"
      >
        {pending === "login" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        Sign In
      </Link>
      <Link
        href="/login?mode=register"
        onClick={(event) => handleNavigation(event, "register")}
        aria-busy={pending === "register"}
        className="btn-primary py-2 text-xs"
      >
        {pending === "register" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        Get Started
      </Link>
    </div>
  );
}

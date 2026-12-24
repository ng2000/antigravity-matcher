"use client";

import { LogOut, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { request } from "@/lib/client";
import { forgetPush, pushEndpoint } from "@/lib/push-client";
import { Logo } from "./ui/Logo";
import { Button, Sheet, Spinner, ToastProvider, useToast } from "./ui";

export interface NavItem<T extends string> {
  key: T;
  label: string;
  icon: LucideIcon;
  badge?: number;
  /** Something here is waiting, with no number to show. */
  dot?: boolean;
}

export function useSignOut() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    try {
      await request("/api/auth/logout", { method: "POST", json: { endpoint: await pushEndpoint() } });
    } catch {
      // Still signed in: leaving now would look signed out on a shared phone.
      setBusy(false);
      toast.error("Couldn't sign out. Check your connection and try again.");
      return;
    }
    await forgetPush();
    // A full load drops every cached screen from memory.
    window.location.assign("/");
  }
  return { busy, signOut };
}

/** The question before signing out, the same for members, bureaus and administrators. */
export function SignOutSheet({ email, onClose }: { email: string; onClose: () => void }) {
  const { busy, signOut } = useSignOut();
  return (
    <Sheet title="Sign out of Sutra?" size="sm" onClose={onClose}>
      <div className="space-y-5 p-5">
        <p className="break-words text-stone-700">You sign in with {email} and your password.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Stay signed in</Button>
          <Button busy={busy} onClick={signOut}>Sign out</Button>
        </div>
      </div>
    </Sheet>
  );
}

/** The sign-out icon in the phone header of the bureau and admin workspaces. */
export function SignOutButton({ email }: { email: string }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAsking(true)} className="icon-btn" aria-label="Sign out">
        <LogOut className="h-5 w-5" />
      </button>
      {asking && <SignOutSheet email={email} onClose={() => setAsking(false)} />}
    </>
  );
}

function Badge({ count, className = "" }: { count?: number; className?: string }) {
  if (!count) return null;
  return (
    <span className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-marigold px-1.5 text-xs font-bold text-plum-deep ${className}`}>
      {count > 99 ? "99+" : count}
      <span className="sr-only"> new</span>
    </span>
  );
}

function Dot({ className = "" }: { className?: string }) {
  return <span data-dot aria-hidden="true" className={`h-2.5 w-2.5 rounded-full bg-marigold ${className}`} />;
}

/** Sidebar on desktop, bottom bar on phones. Shared by the member, bureau and admin workspaces. */
export function AppShell<T extends string>({
  nav,
  active,
  onNavigate,
  userName,
  context,
  children,
  immersive = false,
  email,
  headerAction,
}: {
  nav: readonly NavItem<T>[];
  active: T;
  onNavigate: (key: T) => void;
  userName: string;
  context: string;
  children: React.ReactNode;
  /** Hides the phone bars, e.g. inside a conversation. */
  immersive?: boolean;
  /** The sign-in email, named in the sign-out question. */
  email: string;
  /** What sits opposite the logo in the phone header. The member app has nothing there. */
  headerAction?: React.ReactNode;
}) {
  const [signingOut, setSigningOut] = useState(false);
  return (
    <div className="min-h-dvh lg:pl-64">
      <a href="#main" className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>

      <aside className="on-plum no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-plum px-4 py-6 text-white lg:flex">
        <div className="px-2"><Logo light /></div>
        <nav aria-label="Main" className="mt-9 space-y-1">
          {nav.map(({ key, label, icon: Icon, badge, dot }) => (
            <button
              key={key}
              type="button"
              onClick={() => onNavigate(key)}
              aria-current={active === key ? "page" : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] font-medium transition-colors ${
                active === key ? "bg-white/15 text-white" : "text-white/75 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className={`h-5 w-5 ${active === key ? "text-marigold" : ""}`} aria-hidden="true" />
              <span className="flex-1">{label}</span>
              <Badge count={badge} />
              {dot && <Dot />}
            </button>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/15 px-2 pt-4">
          <p className="truncate font-semibold">{userName}</p>
          <p className="truncate text-sm text-white/70">{context}</p>
          <button type="button" onClick={() => setSigningOut(true)} className="mt-3 inline-flex items-center gap-2 rounded-lg py-1 text-sm font-medium text-white/80 hover:text-white">
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
          </button>
        </div>
      </aside>

      <header className={`no-print sticky top-0 z-20 items-center justify-between border-b border-stone-200 bg-canvas/95 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur lg:hidden ${immersive ? "hidden" : "flex"}`}>
        <span className="flex min-h-[44px] items-center"><Logo /></span>
        {headerAction}
      </header>

      <main id="main" className={immersive ? "lg:px-8 lg:py-8" : "px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8"}>
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      {signingOut && <SignOutSheet email={email} onClose={() => setSigningOut(false)} />}

      <nav
        aria-label="Main"
        className={`no-print fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden ${immersive ? "hidden" : "flex"}`}
      >
        {nav.map(({ key, label, icon: Icon, badge, dot }) => (
          <button
            key={key}
            type="button"
            onClick={() => onNavigate(key)}
            aria-current={active === key ? "page" : undefined}
            className={`relative flex min-h-[60px] min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium ${
              active === key ? "text-brand-700" : "text-stone-500"
            }`}
          >
            <span className={`relative rounded-full px-4 py-0.5 ${active === key ? "bg-brand-100" : ""}`}>
              <Icon className="h-5 w-5" aria-hidden="true" />
              <Badge count={badge} className="absolute -right-1 -top-1.5" />
              {dot && <Dot className="absolute right-2 top-0" />}
            </span>
            <span className="max-w-full truncate px-0.5">{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

export function PageTitle({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="font-serif text-3xl text-stone-900 sm:text-4xl">{title}</h1>
        {children && <p className="mt-1 max-w-2xl text-stone-600">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export { ToastProvider };

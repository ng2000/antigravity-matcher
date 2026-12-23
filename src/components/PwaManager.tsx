"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { APP_NAME } from "@/lib/branding";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "sway_pwa_install_dismissed";

export function PwaManager() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register service worker (production or localhost)
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Non-blocking in unsupported WebViews
      });
    }

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      Boolean((window.navigator as any).standalone);
    if (isStandalone) return;

    const alreadyDismissed = window.sessionStorage.getItem(DISMISS_KEY) === "1";
    setDismissed(alreadyDismissed);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setShowIosHint(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    // Show subtle iOS Safari install guide on mobile Apple devices
    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
    if (isIos && isSafari) {
      setShowIosHint(true);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
    }
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  }

  if (dismissed || (!deferredPrompt && !showIosHint)) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-md no-print">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-white/95 px-4 py-3 shadow-xl backdrop-blur">
        <div className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt={`${APP_NAME} app icon`}
            className="h-10 w-10 shrink-0 rounded-xl shadow-sm"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold text-stone-900">Install {APP_NAME}</div>
            {deferredPrompt ? (
              <p className="truncate text-xs text-stone-500">
                Add {APP_NAME} to your home screen for quick access.
              </p>
            ) : (
              <p className="flex items-center gap-1 text-xs text-stone-500">
                Tap <Share className="inline h-3.5 w-3.5 text-brand-600" /> then{" "}
                <strong>Add to Home Screen</strong>.
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {deferredPrompt && (
            <button
              onClick={handleInstallClick}
              className="btn-primary px-3 py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5" /> Install
            </button>
          )}
          <button
            onClick={handleDismiss}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            aria-label="Dismiss install prompt"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

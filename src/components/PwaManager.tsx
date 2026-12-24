"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Share, X } from "lucide-react";
import { Button } from "./ui";
import { paintThemeColor } from "@/lib/theme-color";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const SNOOZE_KEY = "sutra:installSnoozedUntil";
const SNOOZE_MS = 14 * 86_400_000;

interface Install {
  /** "prompt": the browser can add it. "ios": the reader has to, by hand. Null: nothing to offer. */
  offer: "prompt" | "ios" | null;
  install: () => void;
  snooze: () => void;
}

const InstallContext = createContext<Install>({ offer: null, install: () => {}, snooze: () => {} });
export const useInstall = () => useContext(InstallContext);

/**
 * Registers the service worker and keeps what is needed to offer adding Sutra to the home screen.
 * It draws nothing itself: the offer is an ordinary card where the member manages the app.
 */
export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  // Hidden until the browser has been asked, so a snoozed card never flashes.
  const [snoozed, setSnoozed] = useState(true);

  useEffect(() => {
    try {
      paintThemeColor(window.localStorage.getItem("sutra-theme"));
    } catch {}
  }, []);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Non-blocking in unsupported WebViews
      });
    }

    const standalone = window.matchMedia("(display-mode: standalone)").matches || Boolean((window.navigator as { standalone?: boolean }).standalone);
    if (standalone) return;
    try {
      setSnoozed(Number(window.localStorage.getItem(SNOOZE_KEY)) > Date.now());
    } catch {
      setSnoozed(false);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setPrompt(null);
      setIos(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    const ua = window.navigator.userAgent;
    setIos(/iPhone|iPad|iPod/i.test(ua) && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua));

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!prompt) return;
    await prompt.prompt();
    // The browser allows one question per event, whatever the answer.
    await prompt.userChoice;
    setPrompt(null);
  }, [prompt]);
  const snooze = useCallback(() => {
    setSnoozed(true);
    try {
      window.localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
    } catch {}
  }, []);

  const offer = snoozed ? null : prompt ? "prompt" : ios ? "ios" : null;
  return <InstallContext.Provider value={{ offer, install, snooze }}>{children}</InstallContext.Provider>;
}

export function InstallCard() {
  const { offer, install, snooze } = useInstall();
  if (!offer) return null;
  return (
    <section data-install-card className="card flex items-start gap-3 py-3 pl-5 pr-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" className="mt-1 h-10 w-10 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1 py-1">
        <h2 className="font-semibold">Add Sutra to your home screen</h2>
        {offer === "ios" ? (
          <p className="mt-1 text-sm text-stone-600">
            Tap Share <Share className="inline h-4 w-4 align-text-bottom" aria-hidden="true" />, then Add to Home Screen. On an iPhone, notifications work after you add Sutra to the home screen.
          </p>
        ) : (
          <Button variant="secondary" className="mt-2" onClick={install}>Install</Button>
        )}
      </div>
      <button type="button" className="icon-btn h-11 w-11 shrink-0" aria-label="Hide this card" onClick={snooze}>
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}

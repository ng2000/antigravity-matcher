"use client";

import { Bookmark, Heart, MessageCircle, Sparkles, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "@/lib/client";
import { checklist, type FirstRunStep } from "@/lib/profile-tiers";
import { firstName, voice } from "@/lib/voice";
import { AppShell, ToastProvider } from "../AppShell";
import { Photo, type PhotoReference } from "../PhotoGallery";
import { Button, Sheet, useTab, useToast, type SheetHandle } from "../ui";
import { afterSheets } from "../ui/sheet-stack";
import { nextStepFor, stored, useNudges, type Opens } from "./Checklist";
import { DetailsCheck } from "./DetailsCheck";
import { ChatsView } from "./ChatsView";
import { InterestsView } from "./InterestsView";
import { MatchesView } from "./MatchesView";
import { Onboarding } from "./Onboarding";
import { PreferencesView } from "./PreferencesView";
import { ViewerContext } from "./ProfileSheet";
import { YouView } from "./YouView";
import type { MyProfile, Preference, Started } from "./types";

const TABS = ["matches", "interests", "chats", "saved", "you", "preferences"] as const;
interface Person {
  id: string;
  fullName: string;
  avatarTone: string;
  photos?: PhotoReference[];
  managedByBureau?: unknown;
}

function MatchMoment({ me, person, onMessage, onClose, onAddPhone }: { me: MyProfile; person: Person; onMessage: () => void; onClose: () => void; onAddPhone: () => void }) {
  const sheet = useRef<SheetHandle>(null);
  const canChat = !person.managedByBureau;
  // Photos may have been added since the page loaded.
  const [myPhotos, setMyPhotos] = useState(me.photos);
  useEffect(() => {
    request<{ photos: PhotoReference[] }>("/api/profile/photos").then((d) => setMyPhotos(d.photos)).catch(() => {});
  }, []);
  return (
    <Sheet ref={sheet} title="It's a match" hideHeader size="sm" onClose={onClose}>
      <div className="on-plum bg-plum px-6 pb-8 pt-10 text-center text-white">
        <div className="relative mx-auto h-36 w-72 max-w-full">
          <svg viewBox="0 0 288 144" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <path className="thread-draw" pathLength={1} d="M0 118C48 150 60 20 96 52s60 92 96 40 60-84 96-60" fill="none" stroke="#f2a31b" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <span className="absolute left-6 top-4 h-24 w-24 overflow-hidden rounded-full border-4 border-plum"><Photo photo={myPhotos?.[0]} name={me.fullName} tone={me.avatarTone} /></span>
          <span className="absolute bottom-2 right-6 h-24 w-24 overflow-hidden rounded-full border-4 border-plum"><Photo photo={person.photos?.[0]} name={person.fullName} tone={person.avatarTone} /></span>
        </div>
        <p className="mt-4 font-serif text-3xl">You both said yes</p>
        <p className="mx-auto mt-2 max-w-xs text-white/85">{canChat ? `You and ${person.fullName} can now message each other and see contact details.` : `${person.fullName}'s contact details are now under Interests, in Matched.`}</p>
        {!me.contactPhone && (
          <div className="mt-4 rounded-xl bg-white/10 px-4 py-3 text-sm">
            <p>Add a phone number so {firstName(person.fullName)}&apos;s family can call. Only your matches see it.</p>
            <Button variant="secondary" className="mt-2" onClick={() => sheet.current?.close(onAddPhone)}>Add phone number</Button>
          </div>
        )}
        <div className="mt-6 flex flex-col gap-2">
          <button type="button" onClick={canChat ? onMessage : onClose} className="min-h-[46px] rounded-xl bg-marigold px-5 font-semibold text-plum-deep hover:bg-marigold-soft">{canChat ? `Message ${person.fullName.split(" ")[0]}` : "Done"}</button>
          {canChat && <button type="button" onClick={onClose} className="min-h-[42px] rounded-xl font-medium text-white/85 hover:text-white">Keep browsing</button>}
        </div>
      </div>
    </Sheet>
  );
}

function Workspace({ profile, setProfile, initialPreference, email, started, checkWaiting, onCheck }: { profile: MyProfile; setProfile: (p: Partial<MyProfile>) => void; initialPreference: Preference | null; email: string; started: Started | null; checkWaiting: boolean; onCheck: () => void }) {
  const [tab, go] = useTab(TABS, "matches");
  const [preference, setPreference] = useState(initialPreference);
  const [chatId, setChatId] = useState<string | null>(null);
  const [match, setMatch] = useState<Person | null>(null);
  const [counts, setCounts] = useState({ pendingInterests: 0, unreadMessages: 0 });
  // What the first view of Matches says it is showing. Gone once closed, and on the next visit.
  const [strip, setStrip] = useState(started);
  const toast = useToast();
  const greeted = useRef(false);

  useEffect(() => {
    // A visible profile has no first-run step.
    const url = new URL(window.location.href);
    if (url.searchParams.has("step")) {
      url.searchParams.delete("step");
      url.searchParams.delete("return");
      window.history.replaceState(window.history.state, "", url.pathname + url.search);
    }
    if (!started || greeted.current) return;
    greeted.current = true;
    window.scrollTo(0, 0);
    toast(voice(profile).nowVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = useCallback(() => {
    request<typeof counts>("/api/me/summary").then(setCounts).catch(() => {});
  }, []);
  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 30_000);
    return () => clearInterval(timer);
  }, [refresh]);

  // Partner preferences is a screen, not a tab: it lights the tab it was opened from and returns there.
  const [prefFrom, setPrefFrom] = useState<(typeof TABS)[number]>("matches");
  const leaveGuard = useRef<((leave: () => void) => void) | null>(null);
  /** Changes the address and lets useTab re-read it. */
  const move = (to: (typeof TABS)[number], how: "pushState" | "replaceState", state: unknown = null) =>
    afterSheets(() => {
      window.history[how](state, "", to === "matches" ? window.location.pathname : `${window.location.pathname}?tab=${to}`);
      window.dispatchEvent(new PopStateEvent("popstate"));
      window.scrollTo(0, 0);
    });
  const openPreferences = () => move("preferences", "pushState", { from: tab });
  useEffect(() => {
    if (tab !== "preferences") return;
    const from = (window.history.state as { from?: (typeof TABS)[number] } | null)?.from;
    setPrefFrom(from && TABS.includes(from) ? from : "matches");
  }, [tab]);

  const message = (id: string) => {
    setMatch(null);
    setChatId(id);
    go("chats");
  };
  // What another screen asked You to open.
  const [youOpen, setYouOpen] = useState<Opens | null>(null);
  const openOnYou = (what: Opens) => {
    setYouOpen(what);
    go("you");
  };
  const nudges = useNudges(profile.id);
  const photoCount = profile.photos?.length ?? 0;
  const next = nextStepFor({ profile, photoCount, checkWaiting, nudges, onCheck, onOpen: openOnYou });
  const nav = [
    { key: "matches", label: "Matches", icon: Sparkles },
    { key: "interests", label: "Interests", icon: Heart, badge: counts.pendingInterests },
    { key: "chats", label: "Chats", icon: MessageCircle, badge: counts.unreadMessages },
    { key: "saved", label: "Saved", icon: Bookmark },
    { key: "you", label: "You", icon: UserRound, dot: checkWaiting || (photoCount === 0 && !nudges.closed("photo")) },
  ] as const;

  const shared = { onEditPreferences: openPreferences, onBrowse: () => go("matches"), onMessage: message, onMatched: setMatch, onChanged: refresh, hidden: profile.profileStatus !== "ACTIVE" };
  return (
    <ViewerContext.Provider value={{ profile, openBirth: () => openOnYou("birth") }}>
    <AppShell<(typeof TABS)[number]>
      nav={nav}
      active={tab === "preferences" ? prefFrom : tab}
      onNavigate={(key) => {
        if (key === "chats") setChatId(null);
        // Replaces the preferences entry, so Back does not reopen the form.
        if (tab === "preferences") {
          if (leaveGuard.current) leaveGuard.current(() => move(key, "replaceState"));
          else move(key, "replaceState");
        } else go(key);
      }}
      userName={profile.fullName}
      context={profile.profileCode}
      immersive={tab === "chats" && chatId !== null}
    >
      {tab === "matches" && <MatchesView key="matches" next={next} onInterestSent={(c) => { if (photoCount === 0) nudges.interestSent(firstName(c.fullName)); }} strip={strip} onCloseStrip={() => setStrip(null)} {...shared} />}
      {tab === "saved" && <MatchesView key="saved" saved {...shared} />}
      {tab === "interests" && <InterestsView onMessage={message} onMatched={setMatch} onChanged={refresh} onBrowse={() => go("matches")} />}
      {tab === "chats" && <ChatsView myId={profile.id} activeId={chatId} onOpen={setChatId} onChanged={refresh} onBrowse={() => go("matches")} />}
      {tab === "preferences" && <PreferencesView preference={preference} me={profile} onSaved={setPreference} onBack={() => move(prefFrom, "replaceState")} guard={leaveGuard} />}
      {tab === "you" && <YouView profile={profile} email={email} onProfile={setProfile} onPreferences={openPreferences} checkWaiting={checkWaiting} onCheck={onCheck} open={youOpen} onOpened={() => setYouOpen(null)} />}
      {match && <MatchMoment me={profile} person={match} onMessage={() => message(match.id)} onClose={() => setMatch(null)} onAddPhone={() => openOnYou("contact")} />}
    </AppShell>
    </ViewerContext.Provider>
  );
}

export function MemberApp({ initialProfile, initialPreference, email: initialEmail, firstStep, resumed }: { initialProfile: MyProfile; initialPreference: Preference | null; email: string; firstStep: FirstRunStep; resumed: boolean }) {
  const [profile, setProfile] = useState(initialProfile);
  const [preference, setPreference] = useState(initialPreference);
  const [email, setEmail] = useState(initialEmail);
  const [started, setStarted] = useState<Started | null>(null);
  // API responses don't include photos, so keep the ones already known.
  const update = useCallback((next: Partial<MyProfile>) => setProfile((p) => ({ ...p, ...next, photos: next.photos ?? p.photos })), []);
  // Members from before the check existed see it before the tabs, once in a session until they confirm.
  const waiting = Boolean(profile.onboardedAt) && !profile.detailsConfirmedAt;
  const laterKey = `sutra:checkLater:${profile.id}`;
  /** Null until the browser has been asked whether "Remind me later" was tapped. */
  const [later, setLater] = useState<boolean | null>(null);
  // Stays on for the result screen, after the profile itself counts as confirmed.
  const [finishing, setFinishing] = useState(false);
  useEffect(() => setLater(Boolean(stored(laterKey, "session"))), [laterKey]);
  const checking = finishing || (waiting && later === false);
  return (
    <ToastProvider>
      {waiting && later === null ? null : checking ? (
        <DetailsCheck
          profile={profile}
          onStart={() => setFinishing(true)}
          onLater={() => {
            window.sessionStorage.setItem(laterKey, "1");
            setLater(true);
          }}
          onDone={(next) => {
            update(next);
            setFinishing(false);
            window.scrollTo(0, 0);
          }}
        />
      ) : profile.onboardedAt ? (
        <Workspace profile={profile} setProfile={update} initialPreference={preference} email={email} started={started} checkWaiting={waiting} onCheck={() => setLater(false)} />
      ) : (
        <Onboarding
          profile={profile}
          email={email}
          onEmail={setEmail}
          firstStep={firstStep}
          resumed={resumed}
          onDone={(next, nextPreference, nextStarted) => {
            setPreference(nextPreference);
            setStarted(nextStarted);
            // The next-step card starts from the second session.
            window.sessionStorage.setItem(`sutra:firstSession:${profile.id}`, "1");
            update(next);
          }}
        />
      )}
    </ToastProvider>
  );
}

"use client";

import { Bookmark, Heart, MessageCircle, Sparkles, UserRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { request } from "@/lib/client";
import { AppShell, ToastProvider } from "../AppShell";
import { Photo, type PhotoReference } from "../PhotoGallery";
import { Button, Sheet, useTab } from "../ui";
import { ChatsView } from "./ChatsView";
import { InterestsView } from "./InterestsView";
import { MatchesView } from "./MatchesView";
import { Onboarding } from "./Onboarding";
import { PreferencesView } from "./PreferencesView";
import { YouView } from "./YouView";
import type { MyProfile, Preference } from "./types";

const TABS = ["matches", "interests", "chats", "saved", "you", "preferences"] as const;
interface Person {
  id: string;
  fullName: string;
  avatarTone: string;
  photos?: PhotoReference[];
  managedByBureau?: unknown;
}

function MatchMoment({ me, person, onMessage, onClose }: { me: MyProfile; person: Person; onMessage: () => void; onClose: () => void }) {
  const canChat = !person.managedByBureau;
  // Photos may have been added since the page loaded.
  const [myPhotos, setMyPhotos] = useState(me.photos);
  useEffect(() => {
    request<{ photos: PhotoReference[] }>("/api/profile/photos").then((d) => setMyPhotos(d.photos)).catch(() => {});
  }, []);
  return (
    <Sheet title="It's a match" hideHeader size="sm" onClose={onClose}>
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
        <div className="mt-6 flex flex-col gap-2">
          <button type="button" onClick={canChat ? onMessage : onClose} className="min-h-[46px] rounded-xl bg-marigold px-5 font-semibold text-plum-deep hover:bg-marigold-soft">{canChat ? `Message ${person.fullName.split(" ")[0]}` : "Done"}</button>
          {canChat && <button type="button" onClick={onClose} className="min-h-[42px] rounded-xl font-medium text-white/85 hover:text-white">Keep browsing</button>}
        </div>
      </div>
    </Sheet>
  );
}

function Workspace({ profile, setProfile, initialPreference, email, welcome }: { profile: MyProfile; setProfile: (p: MyProfile) => void; initialPreference: Preference | null; email: string; welcome: boolean }) {
  const [tab, go] = useTab(TABS, "matches");
  const [preference, setPreference] = useState(initialPreference);
  const [chatId, setChatId] = useState<string | null>(null);
  const [match, setMatch] = useState<Person | null>(null);
  const [counts, setCounts] = useState({ pendingInterests: 0, unreadMessages: 0 });
  const [showWelcome, setShowWelcome] = useState(welcome);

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

  const message = (id: string) => {
    setMatch(null);
    setChatId(id);
    go("chats");
  };
  const nav = [
    { key: "matches", label: "Matches", icon: Sparkles },
    { key: "interests", label: "Interests", icon: Heart, badge: counts.pendingInterests },
    { key: "chats", label: "Chats", icon: MessageCircle, badge: counts.unreadMessages },
    { key: "saved", label: "Saved", icon: Bookmark },
    { key: "you", label: "You", icon: UserRound },
  ] as const;

  const shared = { onEditPreferences: () => go("preferences"), onBrowse: () => go("matches"), onMessage: message, onMatched: setMatch, onChanged: refresh, hidden: profile.profileStatus !== "ACTIVE" };
  return (
    <AppShell<(typeof TABS)[number]>
      nav={nav}
      active={tab === "preferences" ? "matches" : tab}
      onNavigate={(key) => { if (key === "chats") setChatId(null); go(key); }}
      userName={profile.fullName}
      context={profile.profileCode}
      immersive={tab === "chats" && chatId !== null}
    >
      {tab === "matches" && <MatchesView key="matches" {...shared} />}
      {tab === "saved" && <MatchesView key="saved" saved {...shared} />}
      {tab === "interests" && <InterestsView onMessage={message} onMatched={setMatch} onChanged={refresh} onBrowse={() => go("matches")} />}
      {tab === "chats" && <ChatsView myId={profile.id} activeId={chatId} onOpen={setChatId} onChanged={refresh} onBrowse={() => go("matches")} />}
      {tab === "preferences" && <PreferencesView preference={preference} myGender={profile.gender} onSaved={(p) => { setPreference(p); go("matches"); }} onBack={() => window.history.back()} />}
      {tab === "you" && <YouView profile={profile} email={email} onProfile={setProfile} onPreferences={() => go("preferences")} />}
      {match && <MatchMoment me={profile} person={match} onMessage={() => message(match.id)} onClose={() => setMatch(null)} />}
      {showWelcome && (
        <Sheet title="Your profile is live" size="sm" onClose={() => setShowWelcome(false)}>
          <div className="space-y-5 p-5">
            <p className="text-stone-700">We&apos;ve set a sensible age range to start. Tell us what else matters and we&apos;ll put the best fits first.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => { setShowWelcome(false); go("preferences"); }}>Set my preferences</Button>
              <Button variant="secondary" onClick={() => setShowWelcome(false)}>Look around first</Button>
            </div>
          </div>
        </Sheet>
      )}
    </AppShell>
  );
}

export function MemberApp({ initialProfile, initialPreference, email }: { initialProfile: MyProfile; initialPreference: Preference | null; email: string }) {
  const [profile, setProfile] = useState(initialProfile);
  const [preference, setPreference] = useState(initialPreference);
  const [welcome, setWelcome] = useState(false);
  // API responses don't include photos, so keep the ones already known.
  const update = useCallback((next: MyProfile) => setProfile((p) => ({ ...p, ...next, photos: next.photos ?? p.photos })), []);
  return (
    <ToastProvider>
      {profile.onboardedAt ? (
        <Workspace profile={profile} setProfile={update} initialPreference={preference} email={email} welcome={welcome} />
      ) : (
        <Onboarding
          profile={profile}
          onDone={async (next) => {
            await request<{ preference: Preference | null }>("/api/preferences").then((d) => setPreference(d.preference)).catch(() => {});
            setWelcome(true);
            update(next);
          }}
        />
      )}
    </ToastProvider>
  );
}

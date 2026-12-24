"use client";

import { Bookmark, Heart, MessageCircle, Sparkles, UserRound } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { APP_NAME } from "@/lib/branding";
import { messageOf, request, RequestError } from "@/lib/client";
import { keepPush, turnPushOn } from "@/lib/push-client";
import { checklist, type FirstRunStep } from "@/lib/profile-tiers";
import { firstName, voice } from "@/lib/voice";
import { AppShell, ToastProvider } from "../AppShell";
import { Photo, type PhotoReference } from "../PhotoGallery";
import { Button, Sheet, useTab, useToast, useUrlState, useViewFocus, type SheetHandle } from "../ui";
import { nextStepFor, PUSH_SNOOZE, stored, useNudges, type Opens } from "./Checklist";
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
type Tab = (typeof TABS)[number];
const TITLES: Record<Tab, string> = { matches: "Matches", interests: "Interests", chats: "Chats", saved: "Saved", you: "You", preferences: "Partner preferences" };
const SCREENS: readonly Tab[] = ["preferences"];

interface Summary {
  pendingInterests: number;
  unreadMessages: number;
  profileViews: number | null;
  /** People who accepted this member's interest, with nothing said yet. */
  newMatchIds: { id: string; canChat: boolean }[];
  people?: (Omit<Person, "managedByBureau"> & { canChat: boolean })[];
}

/** A list of ids kept in this browser. */
const idList = (key: string): string[] => {
  try {
    const kept = JSON.parse(stored(key) ?? "[]");
    return Array.isArray(kept) ? kept : [];
  } catch {
    return [];
  }
};
const keepIds = (key: string, ids: string[]) => {
  try {
    window.localStorage.setItem(key, JSON.stringify([...new Set([...idList(key), ...ids])].slice(-200)));
  } catch {}
};
interface Person {
  id: string;
  fullName: string;
  avatarTone: string;
  photos?: PhotoReference[];
  managedByBureau?: unknown;
}

function MatchMoment({ me, person, accepted, onMessage, onClose, onAddPhone }: { me: MyProfile; person: Person; /** They accepted the member's interest. */ accepted?: boolean; onMessage: () => void; onClose: () => void; onAddPhone: () => void }) {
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
          <span className="absolute left-6 top-4 h-24 w-24 overflow-hidden rounded-full border-4 border-plum"><Photo photo={myPhotos?.[0]} name={me.fullName} tone={me.avatarTone} alt="" /></span>
          <span className="absolute bottom-2 right-6 h-24 w-24 overflow-hidden rounded-full border-4 border-plum"><Photo photo={person.photos?.[0]} name={person.fullName} tone={person.avatarTone} alt="" /></span>
        </div>
        <p className="mt-4 font-serif text-3xl">{accepted ? `${firstName(person.fullName)} accepted your interest` : "You both said yes"}</p>
        <p className="mx-auto mt-2 max-w-xs text-white/85">{canChat ? `You and ${firstName(person.fullName)} can now message each other and see each other's phone, email and date of birth. Either of you can end the match from the chat menu.` : `${person.fullName}'s contact details are now under Interests, in Accepted.`}</p>
        {!me.contactPhone && (
          <div className="mt-4 rounded-xl bg-white/10 px-4 py-3 text-sm">
            <p>Add a phone number so {firstName(person.fullName)}&apos;s family can call. Only your matches see it.</p>
            <Button variant="secondary" className="mt-2" onClick={() => sheet.current?.close(onAddPhone)}>Add phone number</Button>
          </div>
        )}
        <div className="mt-6 flex flex-col gap-2">
          <button type="button" onClick={() => sheet.current?.close(canChat ? onMessage : undefined)} className="min-h-[46px] rounded-xl bg-marigold px-5 font-semibold text-plum-deep hover:bg-marigold-soft">{canChat ? `Message ${person.fullName.split(" ")[0]}` : "Done"}</button>
          {canChat && <button type="button" onClick={() => sheet.current?.close()} className="min-h-[44px] rounded-xl font-medium text-white/85 hover:text-white">Keep browsing</button>}
        </div>
      </div>
    </Sheet>
  );
}

function Workspace({ profile, setProfile, initialPreference, email, started, checkWaiting, onCheck, initialTab, initialChat, initialView }: { profile: MyProfile; setProfile: (p: Partial<MyProfile>) => void; initialPreference: Preference | null; email: string; started: Started | null; checkWaiting: boolean; onCheck: () => void } & Address) {
  const [tab, go, openView] = useTab<Tab>(TABS, "matches", { initialTab: TABS.find((t) => t === initialTab), screens: SCREENS, keepScroll: true });
  const [chatId, setChatId] = useUrlState("chat", initialChat);
  const [view, setView] = useUrlState("view", initialView);
  const [preference, setPreference] = useState(initialPreference);
  // Matches is made on its first visit and then kept, hidden, so filters and position survive.
  const [matchesSeen, setMatchesSeen] = useState(tab === "matches");
  if (tab === "matches" && !matchesSeen) setMatchesSeen(true);
  const [matchesVersion, setMatchesVersion] = useState(0);
  const [match, setMatch] = useState<Person | null>(null);
  /** Acceptances to tell the member about, one sheet each. */
  const [news, setNews] = useState<Person[]>([]);
  const [counts, setCounts] = useState<Summary>({ pendingInterests: 0, unreadMessages: 0, profileViews: null, newMatchIds: [] });
  const [inChat, setInChat] = useState(false);
  // What the first view of Matches says it is showing. Gone once closed, and on the next visit.
  const [strip, setStrip] = useState(started);
  const toast = useToast();
  const greeted = useRef(false);
  const told = useRef(false);
  const toldKey = `sutra:matchShown:${profile.id}`;
  const seenKey = `sutra:matchSeen:${profile.id}`;
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => {
    if (tab !== "interests") setSeen(idList(seenKey));
  }, [tab, seenKey]);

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

  // Each tab keeps its own place on the page.
  const places = useRef<Partial<Record<Tab, number>>>({});
  const shownTab = useRef(tab);
  useEffect(() => {
    const before = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    const remember = () => { places.current[shownTab.current] = window.scrollY; };
    window.addEventListener("scroll", remember, { passive: true });
    return () => {
      window.removeEventListener("scroll", remember);
      window.history.scrollRestoration = before;
    };
  }, []);
  useLayoutEffect(() => {
    if (shownTab.current === tab) return;
    shownTab.current = tab;
    window.scrollTo(0, places.current[tab] ?? 0);
  }, [tab]);

  useViewFocus(`${tab}:${tab === "chats" ? chatId ?? "" : ""}:${view === "viewed" ? view : ""}`, `${TITLES[tab]} | ${APP_NAME}`, { skipFirst: true });

  const refresh = useCallback(() => {
    request<Summary>("/api/me/summary").then((data) => {
      setCounts(data);
      // Only on arrival, so an acceptance never interrupts someone browsing.
      if (told.current) return;
      told.current = true;
      const already = idList(toldKey);
      setNews((data.people ?? []).filter((p) => !already.includes(p.id)).map(({ canChat, ...p }) => ({ ...p, managedByBureau: !canChat })));
    }).catch(() => {});
  }, [toldKey]);
  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 30_000);
    return () => clearInterval(timer);
  }, [refresh]);
  const greeting = match ? null : news[0] ?? null;
  useEffect(() => {
    if (greeting) keepIds(toldKey, [greeting.id]);
  }, [greeting, toldKey]);
  const seenAccepted = useCallback((ids: string[]) => keepIds(seenKey, ids), [seenKey]);

  // Partner preferences is a screen, not a tab: it lights the tab it was opened from and returns there.
  const [prefFrom, setPrefFrom] = useState<Tab>("matches");
  const leaveGuard = useRef<((leave: () => void) => void) | null>(null);
  const openPreferences = () => {
    if (tab !== "preferences") setPrefFrom(tab);
    places.current.preferences = 0;
    go("preferences");
  };

  const message = (id: string) => {
    setMatch(null);
    setNews([]);
    openView("chats", "chat", id);
  };
  const openSettings = () => openView("you", "view", "settings");
  // What another screen asked You to open.
  const [youOpen, setYouOpen] = useState<Opens | null>(null);
  const openOnYou = (what: Opens) => {
    setYouOpen(what);
    go("you");
  };
  const showProfile = async () => {
    try {
      const { profile: saved } = await request<{ profile: MyProfile }>("/api/profile", { method: "PATCH", json: { profileStatus: "ACTIVE" } });
      setProfile(saved);
      toast("Your profile is visible again.");
    } catch (err) {
      toast.error(messageOf(err));
    }
  };
  const nudges = useNudges(profile.id);
  // A phone that signs in again after its alerts were stopped is remembered again.
  useEffect(() => {
    void keepPush(profile.id);
  }, [profile.id]);
  const photoCount = profile.photos?.length ?? 0;
  const turnOnAlerts = async () => {
    try {
      // Closed once the question is answered. Dismissing the browser's question leaves the card.
      if ((await turnPushOn(profile.id)) !== "default") nudges.close("push", PUSH_SNOOZE);
    } catch (err) {
      toast.error(err instanceof RequestError ? err.message : "Couldn't turn on notifications. Check your connection and try again.");
    }
  };
  const next = nextStepFor({ profile, photoCount, checkWaiting, nudges, onCheck, onOpen: openOnYou, onTurnOn: turnOnAlerts });
  // A match with a bureau's client has no chat, so it is counted on Interests until seen there.
  const unseen = counts.newMatchIds.filter((m) => m.canChat || !seen.includes(m.id));
  const bureauNews = view === "accepted" && tab === "interests" ? 0 : unseen.filter((m) => !m.canChat).length;
  const nav = [
    { key: "matches", label: "Matches", icon: Sparkles },
    { key: "interests", label: "Interests", icon: Heart, badge: counts.pendingInterests + bureauNews },
    { key: "chats", label: "Chats", icon: MessageCircle, badge: counts.unreadMessages + unseen.filter((m) => m.canChat).length },
    { key: "saved", label: "Saved", icon: Bookmark },
    { key: "you", label: "You", icon: UserRound, dot: checkWaiting || (photoCount === 0 && !nudges.closed("photo")) },
  ] as const;

  const shared = {
    onEditPreferences: openPreferences,
    onBrowse: () => go("matches"),
    onMessage: message,
    onMatched: setMatch,
    onChanged: refresh,
    status: profile.profileStatus,
    onShowProfile: showProfile,
    onSettings: openSettings,
  };
  const looking = preference && {
    gender: preference.gender && preference.gender !== "Any" ? preference.gender : profile.gender === "Male" ? "Female" : "Male",
    minAge: preference.minAge,
    maxAge: preference.maxAge,
  };
  const person = match ?? greeting;
  const dismiss = () => (match ? setMatch(null) : setNews((list) => list.slice(1)));
  return (
    <ViewerContext.Provider value={{ profile, openBirth: () => openOnYou("birth") }}>
    <AppShell<Tab>
      nav={nav}
      active={tab === "preferences" ? prefFrom : tab}
      onNavigate={(key) => {
        // Leaving a half-changed preferences screen asks first.
        if (tab === "preferences" && leaveGuard.current) leaveGuard.current(() => go(key));
        else go(key);
      }}
      userName={profile.fullName}
      context={profile.profileCode}
      email={email}
      immersive={tab === "chats" && inChat}
    >
      {matchesSeen && (
        <div hidden={tab !== "matches"}>
          <MatchesView key={matchesVersion} onScreen={tab === "matches"} looking={looking} next={next} onInterestSent={(c) => nudges.interestSent(firstName(c.fullName))} strip={strip} onCloseStrip={() => setStrip(null)} {...shared} />
        </div>
      )}
      {tab === "saved" && <MatchesView scope="saved" {...shared} />}
      {tab === "interests" && (
        <InterestsView
          view={view}
          onView={setView}
          viewCount={counts.profileViews}
          viewed={<MatchesView scope="viewers" {...shared} />}
          newIds={unseen.map((m) => m.id)}
          onSeenAccepted={seenAccepted}
          status={profile.profileStatus}
          onSettings={openSettings}
          onMessage={message}
          onMatched={setMatch}
          onChanged={refresh}
          onBrowse={() => go("matches")}
        />
      )}
      {tab === "chats" && <ChatsView myId={profile.id} activeId={chatId} onOpen={setChatId} onChanged={refresh} onBrowse={() => go("matches")} onImmersive={setInChat} />}
      {tab === "preferences" && <PreferencesView preference={preference} me={profile} onSaved={(p) => { setPreference(p); setMatchesVersion((v) => v + 1); }} onBack={() => go(prefFrom)} guard={leaveGuard} />}
      {tab === "you" && <YouView profile={profile} email={email} view={view} onView={setView} onProfile={setProfile} onPreferences={openPreferences} checkWaiting={checkWaiting} onCheck={onCheck} open={youOpen} onOpened={() => setYouOpen(null)} onPassesRestored={() => setMatchesVersion((v) => v + 1)} />}
      {person && <MatchMoment key={person.id} me={profile} person={person} accepted={!match} onMessage={() => message(person.id)} onClose={dismiss} onAddPhone={() => { setNews([]); openOnYou("contact"); }} />}
    </AppShell>
    </ViewerContext.Provider>
  );
}

type Address = { initialTab?: string | null; initialChat?: string | null; initialView?: string | null };

export function MemberApp({ initialProfile, initialPreference, email: initialEmail, firstStep, resumed, ...address }: { initialProfile: MyProfile; initialPreference: Preference | null; email: string; firstStep: FirstRunStep; resumed: boolean } & Address) {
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
        <Workspace {...address} profile={profile} setProfile={update} initialPreference={preference} email={email} started={started} checkWaiting={waiting} onCheck={() => setLater(false)} />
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

/**
 * One wording helper for every screen and server message about a profile.
 *
 * A member who made the profile for themselves is addressed as "you". A parent, brother, sister,
 * relative or friend reads the bride's or groom's name instead ("Asha's birth details"), or
 * "your daughter" until the name is typed. Bureau and admin forms say "the client" and "they".
 *
 * Pure: no imports from the server, so client components can use it.
 */

export type VoiceMode = "member" | "staff";
export type VoiceKind = "self" | "relative" | "staff";

export interface VoiceProfile {
  /** Self | Parent | Sibling | Relative | Friend (| Bureau for a bureau's client). */
  managedByLabel?: string | null;
  /** Male | Female, or empty before bride or groom is known. */
  gender?: string | null;
  fullName?: string | null;
}

export interface Voice {
  kind: VoiceKind;
  /** you | Asha | your daughter | the client */
  who: string;
  /** your | Asha's | your daughter's | their */
  whose: string;
  /** you | she | he | they */
  they: string;
  /** you | her | him | them */
  them: string;
  /** your | her | his | their */
  their: string;

  /** Sign-up screen 2: "Your name and date of birth" / "Your daughter's name and date of birth". */
  nameHeading: string;
  /** "Birth details" / "Asha's birth details". */
  birthHeading: string;
  /** "Your horoscope" / "Asha's horoscope". */
  horoscopeTitle: string;
  /** The same for everyone. */
  shareQuestion: string;
  /** "A few basics" / "A few basics about Asha". */
  basicsHeading: string;
  /** "Where do you live now?" / "Where does she live now?". */
  whereQuestion: string;
  /** "What do you do?" / "What does she do?". */
  workQuestion: string;
  /** "Same as where you live now: Pune" / "Same as where she lives now: Pune". */
  sameAsHome: (city: string) => string;
  /** The second answer to "Any children?": "Yes, living with me" / "Yes, living with her". */
  childrenWith: string;
  /** "Add your height to finish." / "Add Asha's height to finish." */
  addToFinish: (what: string) => string;
  /** "About you" / "About Asha". */
  aboutTitle: string;
  /** "A few lines about you" / "A few lines about Asha" / "A few lines about them". */
  aboutLabel: string;
  /** "Phone number (optional)" / "Phone number families should call (optional)". */
  phoneLabel: string;
  /** "Shown only after a match." / "Yours or Asha's. Shown only after a match." */
  phoneHint: string;
  /** The hint with what else the number is used for. */
  phoneHintFull: string;
  /** "I am looking to marry." / "Asha knows about this profile and is looking to marry." */
  consent: string;
  /** "Show my profile" / "Show Asha's profile". */
  showProfile: string;
  /** "Members can now see your profile." / "Members can now see Asha's profile." */
  nowVisible: string;
  /** "Your profile is hidden, so you can browse but not send interests." */
  hiddenBanner: string;
  /** "5 people viewed your profile in the last 30 days". */
  viewed: (people: number) => string;
  /** "Welcome back, Asha. 3 steps left." / "Welcome back, Ramesh. 3 steps left for Asha's profile." */
  welcomeBack: (accountName: string | null | undefined, stepsLeft: number) => string;
}

// Only words that are never a given name. "Sri" and "Kumari" are left out: they often are one.
const TITLES = new Set(["dr", "mr", "mrs", "ms", "miss", "shri", "smt", "prof"]);

/** "Asha" from "Asha Rao". A title in front ("Dr. Asha Rao") is skipped. */
export function firstName(fullName: string | null | undefined): string {
  const words = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  const name = words.find((word, i) => i === words.length - 1 || !TITLES.has(word.replace(/\.$/, "").toLowerCase()));
  return name ?? "";
}

const cap = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "your daughter" and so on, for the time before the name is typed. */
function relationPhrase(label: string, gender: string): string {
  const female = gender === "Female";
  const male = gender === "Male";
  if (label === "Parent") return female ? "your daughter" : male ? "your son" : "your son or daughter";
  if (label === "Sibling") return female ? "your sister" : male ? "your brother" : "your brother or sister";
  if (label === "Friend") return "your friend";
  return "your relative";
}

const PRONOUNS = {
  Female: { they: "she", them: "her", their: "her" },
  Male: { they: "he", them: "him", their: "his" },
  unknown: { they: "they", them: "them", their: "their" },
} as const;

/** The wording for one profile. `mode` is "staff" on bureau and admin screens. */
export function voice(profile: VoiceProfile | null | undefined, mode: VoiceMode = "member"): Voice {
  const label = (profile?.managedByLabel ?? "").trim() || "Self";
  const gender = profile?.gender ?? "";
  const kind: VoiceKind = mode === "staff" || label === "Bureau" ? "staff" : label === "Self" ? "self" : "relative";
  const recovery = "We also call this number to confirm it is you if you forget your password.";

  if (kind === "self") {
    return {
      kind,
      who: "you",
      whose: "your",
      they: "you",
      them: "you",
      their: "your",
      nameHeading: "Your name and date of birth",
      birthHeading: "Birth details",
      horoscopeTitle: "Your horoscope",
      shareQuestion: "Show this horoscope to others?",
      basicsHeading: "A few basics",
      whereQuestion: "Where do you live now?",
      workQuestion: "What do you do?",
      sameAsHome: (city) => `Same as where you live now: ${city}`,
      childrenWith: "Yes, living with me",
      addToFinish: (what) => `Add your ${what} to finish.`,
      aboutTitle: "About you",
      aboutLabel: "A few lines about you",
      phoneLabel: "Phone number (optional)",
      phoneHint: "Shown only after a match.",
      phoneHintFull: `Shown only after a match. ${recovery}`,
      consent: "I am looking to marry.",
      showProfile: "Show my profile",
      nowVisible: "Members can now see your profile.",
      hiddenBanner: "Your profile is hidden, so you can browse but not send interests.",
      viewed: (people) =>
        people > 0 ? `${plural(people, "person", "people")} viewed your profile in the last 30 days` : "Nobody has viewed your profile in the last 30 days",
      welcomeBack: (_accountName, stepsLeft) => {
        const name = firstName(profile?.fullName);
        return `Welcome back${name ? `, ${name}` : ""}. ${plural(stepsLeft, "step", "steps")} left.`;
      },
    };
  }

  if (kind === "staff") {
    return {
      kind,
      who: "the client",
      whose: "their",
      they: "they",
      them: "them",
      their: "their",
      nameHeading: "The client's name and date of birth",
      birthHeading: "Birth details",
      horoscopeTitle: "Their horoscope",
      shareQuestion: "Show this horoscope to others?",
      basicsHeading: "A few basics about them",
      whereQuestion: "Where do they live now?",
      workQuestion: "What do they do?",
      sameAsHome: (city) => `Same as where they live now: ${city}`,
      childrenWith: "Yes, living with them",
      addToFinish: (what) => `Add their ${what} to finish.`,
      aboutTitle: "About them",
      aboutLabel: "A few lines about them",
      phoneLabel: "Phone number (optional)",
      phoneHint: "Shown only after a match.",
      phoneHintFull: "Shown only after a match.",
      consent: "My client knows about this profile and agrees to these details being shared on Sutra.",
      showProfile: "Show this profile",
      nowVisible: "Members can now see this profile.",
      hiddenBanner: "This profile is hidden, so it cannot send or receive interests.",
      viewed: (people) =>
        people > 0 ? `${plural(people, "person", "people")} viewed this profile in the last 30 days` : "Nobody has viewed this profile in the last 30 days",
      welcomeBack: (_accountName, stepsLeft) => `Welcome back. ${plural(stepsLeft, "step", "steps")} left for this profile.`,
    };
  }

  // A parent, brother, sister, relative or friend.
  const relation = relationPhrase(label, gender);
  const name = firstName(profile?.fullName);
  const who = name || relation;
  const whose = `${who}'s`;
  const { they, them, their } = PRONOUNS[gender === "Female" || gender === "Male" ? gender : "unknown"];
  const one = they !== "they"; // "she lives", but "they live"
  return {
    kind,
    who,
    whose,
    they,
    them,
    their,
    // Shown before the name is typed, and it stays the same once it is.
    nameHeading: `${cap(relation)}'s name and date of birth`,
    birthHeading: `${cap(whose)} birth details`,
    horoscopeTitle: `${cap(whose)} horoscope`,
    shareQuestion: "Show this horoscope to others?",
    basicsHeading: `A few basics about ${who}`,
    whereQuestion: `Where ${one ? "does" : "do"} ${they} live now?`,
    workQuestion: `What ${one ? "does" : "do"} ${they} do?`,
    sameAsHome: (city) => `Same as where ${they} ${one ? "lives" : "live"} now: ${city}`,
    childrenWith: `Yes, living with ${them}`,
    addToFinish: (what) => `Add ${whose} ${what} to finish.`,
    aboutTitle: `About ${who}`,
    aboutLabel: `A few lines about ${who}`,
    phoneLabel: "Phone number families should call (optional)",
    phoneHint: `Yours or ${whose}. Shown only after a match.`,
    phoneHintFull: `Yours or ${whose}. Shown only after a match. ${recovery}`,
    consent: `${cap(who)} knows about this profile and is looking to marry.`,
    showProfile: `Show ${whose} profile`,
    nowVisible: `Members can now see ${whose} profile.`,
    hiddenBanner: `${cap(whose)} profile is hidden, so you can browse but not send interests.`,
    viewed: (people) =>
      people > 0 ? `${plural(people, "person", "people")} viewed ${whose} profile in the last 30 days` : `Nobody has viewed ${whose} profile in the last 30 days`,
    welcomeBack: (accountName, stepsLeft) => {
      // The account holder is greeted by their own name. An account that still carries the
      // profile's name (the old sign-up had one name box) is greeted without a name.
      const same = (accountName ?? "").trim().toLowerCase().replace(/\s+/g, " ") === (profile?.fullName ?? "").trim().toLowerCase().replace(/\s+/g, " ");
      const holder = same ? "" : firstName(accountName);
      return `Welcome back${holder ? `, ${holder}` : ""}. ${plural(stepsLeft, "step", "steps")} left for ${whose} profile.`;
    },
  };
}

export const RELIGIONS = [
  "Hindu",
  "Sikh",
  "Muslim",
  "Christian",
  "Jain",
  "Buddhist",
  "Parsi",
  "Jewish",
  "Other",
  "No religion",
];

/** Families of these religions are asked for birth details directly; the others are asked first whether they use horoscopes. */
export const HOROSCOPE_RELIGIONS = ["Hindu", "Jain", "Sikh", "Buddhist"];
/** Religions that are offered the gotra box. */
export const GOTRA_RELIGIONS = ["Hindu", "Jain", "Sikh"];

export const COMMUNITY_OTHER = "Other";
export const PREFER_NOT_TO_SAY = "Prefer not to say";

/**
 * The community list for each religion that has one, A to Z. The form adds "Other" (with a text
 * box) and "Prefer not to say" itself. Buddhist, Parsi, Jewish and Other get a free text box, and
 * "No religion" is not asked (communityRule in profile-tiers.ts).
 */
export const COMMUNITIES_BY_RELIGION: Record<string, readonly string[]> = {
  Hindu: [
    "Agarwal",
    "Arora",
    "Arya Vysya",
    "Balija",
    "Baniya",
    "Bengali",
    "Bhumihar",
    "Billava",
    "Brahmin",
    "Bunt",
    "Chettiar",
    "Devanga",
    "Ezhava",
    "Goud",
    "Gounder",
    "Gujarati",
    "Gujjar",
    "Iyengar",
    "Iyer",
    "Jat",
    "Kalita",
    "Kamma",
    "Kapu",
    "Kayastha",
    "Khandayat",
    "Khatri",
    "Koli",
    "Kshatriya",
    "Kunbi",
    "Kurmi",
    "Kushwaha",
    "Lingayat",
    "Lohana",
    "Maheshwari",
    "Mahishya",
    "Mali",
    "Maratha",
    "Marwari",
    "Mudaliar",
    "Nadar",
    "Naidu",
    "Nair",
    "Padmashali",
    "Patel",
    "Punjabi",
    "Rajput",
    "Reddy",
    "Saini",
    "Scheduled Caste",
    "Scheduled Tribe",
    "Sindhi",
    "Teli",
    "Thevar",
    "Vanniyar",
    "Velama",
    "Vishwakarma",
    "Vokkaliga",
    "Yadav",
  ],
  Sikh: [
    "Ahluwalia",
    "Arora",
    "Jat",
    "Kamboj",
    "Khatri",
    "Labana",
    "Mazhabi",
    "Rajput",
    "Ramdasia",
    "Ramgarhia",
    "Ravidasia",
    "Saini",
  ],
  Muslim: ["Dawoodi Bohra", "Khoja", "Memon", "Shia", "Sunni"],
  Christian: [
    "Baptist",
    "Catholic",
    "Church of North India",
    "Church of South India",
    "Mar Thoma",
    "Orthodox",
    "Pentecostal",
    "Protestant",
    "Syrian Christian",
  ],
  Jain: ["Digambar", "Shwetambar"],
};

/** What the community question is called. Muslims are asked for a sect, Christians for a denomination. */
export const COMMUNITY_LABEL: Record<string, string> = {
  Hindu: "Community",
  Sikh: "Community",
  Muslim: "Sect",
  Christian: "Denomination",
  Jain: "Community",
  Buddhist: "Community",
  Parsi: "Community",
  Jewish: "Community",
  Other: "Community",
  "No religion": "Community",
};

export function communityLabel(religion: string | null | undefined): string {
  return COMMUNITY_LABEL[religion ?? ""] ?? "Community";
}

/** Every listed community, A to Z, then the two catch-alls. Preferences and filters choose from this. */
export const COMMUNITIES: string[] = [
  ...Array.from(new Set(Object.values(COMMUNITIES_BY_RELIGION).flat())).sort(),
  COMMUNITY_OTHER,
  PREFER_NOT_TO_SAY,
];

/** What filters and preferences offer: a withheld answer is not something to search for. */
export const COMMUNITY_CHOICES: string[] = COMMUNITIES.filter((value) => value !== PREFER_NOT_TO_SAY);

/** Offered first, as chips, before the full list. */
export const COMMON_MOTHER_TONGUES = ["Hindi", "Bengali", "Marathi", "Telugu", "Tamil", "Gujarati", "Urdu", "Kannada"];

/** A to Z. "Other" comes last and opens a text box. */
export const MOTHER_TONGUES = [
  "Assamese",
  "Awadhi",
  "Bengali",
  "Bhojpuri",
  "Chhattisgarhi",
  "Dogri",
  "English",
  "Garhwali",
  "Gujarati",
  "Haryanvi",
  "Hindi",
  "Kannada",
  "Kashmiri",
  "Khasi",
  "Kodava",
  "Konkani",
  "Kumaoni",
  "Magahi",
  "Maithili",
  "Malayalam",
  "Manipuri",
  "Marathi",
  "Marwari",
  "Mizo",
  "Nepali",
  "Odia",
  "Pahari",
  "Punjabi",
  "Rajasthani",
  "Santali",
  "Sindhi",
  "Tamil",
  "Telugu",
  "Tulu",
  "Urdu",
  "Other",
];

export const EDUCATIONS = [
  "B.Tech / B.E.",
  "M.Tech / M.S.",
  "MBA / PGDM",
  "MBBS / MD",
  "CA / CFA",
  "LLB / LLM",
  "B.Des / M.Des",
  "B.Sc / M.Sc",
  "Ph.D",
  "B.Com / M.Com",
  "BA / MA",
  "BBA / BCA / MCA",
  "B.Pharm / M.Pharm",
  "B.Ed / M.Ed",
  "BDS / MDS",
  "Diploma",
  "Class 12",
  "Class 10",
  "Other",
];

/** Suggested while typing in "What do you do?". */
export const PROFESSION_SUGGESTIONS = [
  "Software engineer",
  "Teacher",
  "Doctor",
  "Business owner",
  "Government employee",
  "Bank officer",
  "Chartered accountant",
  "Lawyer",
  "Nurse",
  "Professor",
  "Civil servant",
  "Homemaker",
];
/** One-tap answers under the same box. */
export const PROFESSION_QUICK = ["Student", "Not working"];

// The stored values of diet and marital status never change. What people read comes from the
// label maps below, in sentence case.
export const DIETS = ["Vegetarian", "Eggetarian", "Non-Vegetarian", "Vegan", "Jain"];
export const DIET_LABEL: Record<string, string> = {
  Vegetarian: "Vegetarian",
  Eggetarian: "Eggetarian",
  "Non-Vegetarian": "Non-vegetarian",
  Vegan: "Vegan",
  Jain: "Jain",
};
export const dietLabel = (value: string) => DIET_LABEL[value] ?? value;

export const MARITAL_STATUSES = [
  "Never Married",
  "Divorced",
  "Widowed",
  "Awaiting Divorce",
];
export const NEVER_MARRIED = "Never Married";
export const MARITAL_STATUS_LABEL: Record<string, string> = {
  "Never Married": "Never married",
  Divorced: "Divorced",
  Widowed: "Widowed",
  "Awaiting Divorce": "Awaiting divorce",
};
export const maritalStatusLabel = (value: string) => MARITAL_STATUS_LABEL[value] ?? value;

/** "Any children?" Asked only when the marital status is not "Never Married". */
export const CHILDREN = [
  { value: "NONE", label: "No" },
  { value: "WITH_ME", label: "Yes, living with me" },
  { value: "ELSEWHERE", label: "Yes, living elsewhere" },
] as const;
export const CHILDREN_VALUES: readonly string[] = CHILDREN.map((c) => c.value);

export const PIPELINE_STAGES = [
  { key: "SHORTLISTED", label: "Shortlisted", color: "bg-slate-100 text-slate-700" },
  { key: "SHARED", label: "Biodata Shared", color: "bg-blue-100 text-blue-700" },
  { key: "FAMILY_INTERESTED", label: "Family Interested", color: "bg-amber-100 text-amber-800" },
  { key: "MEETING_FIXED", label: "Meeting Fixed", color: "bg-purple-100 text-purple-700" },
  { key: "FINALIZED", label: "Match Finalized", color: "bg-emerald-100 text-emerald-700" },
  { key: "CLOSED", label: "Closed", color: "bg-rose-100 text-rose-700" },
] as const;

export const AVATAR_TONES = [
  "#be123c",
  "#9f1239",
  "#0f766e",
  "#1d4ed8",
  "#7c2d12",
  "#6d28d9",
  "#0369a1",
  "#b45309",
];

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const DRINK_SMOKE = ["No", "Occasionally", "Yes"];
export const FAMILY_TYPES = ["Nuclear", "Joint"];
export const FAMILY_VALUES = ["Traditional", "Moderate", "Liberal"];
export const MANAGED_BY = ["Self", "Parent", "Sibling", "Relative", "Friend"];

/** Shown on a profile and on the biodata, in place of the stored "who is this profile for" value. */
export const CREATED_BY_LABEL: Record<string, string> = {
  Self: "Created by the member",
  Parent: "Created by a parent",
  Sibling: "Created by a brother or sister",
  Relative: "Created by a relative",
  Friend: "Created by a friend",
};

/** The word in brackets after a contact person's name: "Contact: Ramesh Gupta (parent)". */
export const RELATION_WORD: Record<string, string> = {
  Parent: "parent",
  Sibling: "brother or sister",
  Relative: "relative",
  Friend: "friend",
};

export const CITY_STATE: Record<string, string> = {
  "Delhi NCR": "Delhi",
  Mumbai: "Maharashtra",
  Bengaluru: "Karnataka",
  Hyderabad: "Telangana",
  Pune: "Maharashtra",
  Chandigarh: "Chandigarh",
  Jaipur: "Rajasthan",
  Ahmedabad: "Gujarat",
  Kolkata: "West Bengal",
  Chennai: "Tamil Nadu",
  Lucknow: "Uttar Pradesh",
  Kochi: "Kerala",
  Indore: "Madhya Pradesh",
  Bhopal: "Madhya Pradesh",
  Surat: "Gujarat",
  Vadodara: "Gujarat",
  Nagpur: "Maharashtra",
  Nashik: "Maharashtra",
  Patna: "Bihar",
  Ranchi: "Jharkhand",
  Bhubaneswar: "Odisha",
  Guwahati: "Assam",
  Dehradun: "Uttarakhand",
  Amritsar: "Punjab",
  Ludhiana: "Punjab",
  Varanasi: "Uttar Pradesh",
  Kanpur: "Uttar Pradesh",
  Coimbatore: "Tamil Nadu",
  Madurai: "Tamil Nadu",
  Visakhapatnam: "Andhra Pradesh",
  Vijayawada: "Andhra Pradesh",
  Thiruvananthapuram: "Kerala",
  Mysuru: "Karnataka",
  Mangaluru: "Karnataka",
  Goa: "Goa",
  Jammu: "Jammu and Kashmir",
  Raipur: "Chhattisgarh",
};

export function minimumAge(gender: string): number {
  return gender === "Male" ? 21 : 18;
}

export const CITIES = Object.keys(CITY_STATE);

/** The 28 states and 8 union territories, A to Z, spelt as the bundled town list spells them. */
export const INDIA_STATES = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

/**
 * Places that count as one city when people search or set a preference. The first two keys are
 * the app's own names; the towns are written exactly as the bundled town list stores them
 * (it has "Madgaon", with "Margao" only as an old name).
 */
export const METRO_AREAS: Record<string, readonly string[]> = {
  "Delhi NCR": ["Delhi", "New Delhi", "Noida", "Greater Noida", "Gurugram", "Ghaziabad", "Faridabad"],
  Mumbai: ["Navi Mumbai", "Thane"],
  Goa: ["Panjim", "Madgaon", "Mormugao", "Mapusa", "Ponda", "Vasco da Gama"],
};

const cityKey = (name: string | null | undefined) => (name ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Every stored city name that counts as `city`: the name itself, the towns of its metro area
 * ("Delhi NCR" also covers Noida), and the area a town belongs to (older profiles in Noida are
 * stored as "Delhi NCR"). Two towns of one area are still two cities.
 */
export function citiesMatching(city: string): string[] {
  const key = cityKey(city);
  if (!key) return [];
  const names = [city.trim()];
  for (const [area, towns] of Object.entries(METRO_AREAS)) {
    if (cityKey(area) === key) names.push(...towns);
    else if (towns.some((town) => cityKey(town) === key)) names.push(area);
  }
  return names;
}

/** Whether a city filter or preference for `wanted` covers someone living in `city`. Case is ignored. */
export function sameCity(wanted: string, city: string): boolean {
  const key = cityKey(city);
  return key !== "" && citiesMatching(wanted).some((name) => cityKey(name) === key);
}

/** Calculated on save, never typed. The filter offers these three. */
export const MANGLIK_OPTIONS = ["No", "Yes", "Partial"];

export const RASHIS = [
  "Mesha (Aries)", "Vrishabha (Taurus)", "Mithuna (Gemini)", "Karka (Cancer)", "Simha (Leo)", "Kanya (Virgo)",
  "Tula (Libra)", "Vrishchika (Scorpio)", "Dhanu (Sagittarius)", "Makara (Capricorn)", "Kumbha (Aquarius)", "Meena (Pisces)",
];

export const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha",
  "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula",
  "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
];

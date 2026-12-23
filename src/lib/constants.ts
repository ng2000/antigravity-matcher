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

export const COMMUNITIES = [
  "Punjabi",
  "Brahmin",
  "Agarwal",
  "Maratha",
  "Gujarati",
  "Rajput",
  "Sindhi",
  "Kayastha",
  "Nair",
  "Reddy",
  "Jat",
  "Sunni",
  "Catholic",
  "Digambar",
  "Khatri",
  "Bengali",
  "Baniya",
  "Iyer",
  "Iyengar",
  "Kshatriya",
  "Yadav",
  "Patel",
  "Lingayat",
  "Vokkaliga",
  "Kamma",
  "Kapu",
  "Nadar",
  "Ezhava",
  "Shia",
  "Syrian Christian",
  "Protestant",
  "Shwetambar",
  "Ramgarhia",
  "Scheduled Caste",
  "Scheduled Tribe",
  "Other",
  "Prefer not to say",
];

export const MOTHER_TONGUES = [
  "Hindi",
  "Punjabi",
  "Marathi",
  "Gujarati",
  "Bengali",
  "Tamil",
  "Telugu",
  "Malayalam",
  "Kannada",
  "Urdu",
  "English",
  "Odia",
  "Assamese",
  "Bhojpuri",
  "Konkani",
  "Kashmiri",
  "Sindhi",
  "Marwari",
  "Maithili",
  "Nepali",
  "Tulu",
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

export const DIETS = ["Vegetarian", "Eggetarian", "Non-Vegetarian", "Vegan", "Jain"];

export const MARITAL_STATUSES = [
  "Never Married",
  "Divorced",
  "Widowed",
  "Awaiting Divorce",
];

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

export const MANGLIK_OPTIONS = ["No", "Yes", "Partial", "Don't know"];

export const RASHIS = [
  "Mesha (Aries)", "Vrishabha (Taurus)", "Mithuna (Gemini)", "Karka (Cancer)", "Simha (Leo)", "Kanya (Virgo)",
  "Tula (Libra)", "Vrishchika (Scorpio)", "Dhanu (Sagittarius)", "Makara (Capricorn)", "Kumbha (Aquarius)", "Meena (Pisces)",
];

export const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha",
  "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula",
  "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
];

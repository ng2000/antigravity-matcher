export const RELIGIONS = [
  "Hindu",
  "Sikh",
  "Muslim",
  "Christian",
  "Jain",
  "Buddhist",
  "Parsi",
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
];

export const CITIES = [
  "Delhi NCR",
  "Mumbai",
  "Bengaluru",
  "Hyderabad",
  "Pune",
  "Chandigarh",
  "Jaipur",
  "Ahmedabad",
  "Kolkata",
  "Chennai",
  "Lucknow",
  "Kochi",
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

/**
 * Adds or removes 100 demonstration members so the app can be tried with a full directory.
 *
 *   npx tsx scripts/demo-profiles.ts           add (safe to run again: existing ones are skipped)
 *   npx tsx scripts/demo-profiles.ts --remove  delete every demonstration member and their photos
 *
 * Every demonstration account uses an @demo.sutra.example email and a SUT-D profile ID, nobody
 * can sign in to them, and their photos are drawn illustrations, not pictures of real people.
 * Remove them before inviting real members.
 */
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";
import { CITY_STATE, COMMUNITIES_BY_RELIGION, EDUCATIONS, MOTHER_TONGUES, RELIGIONS } from "../src/lib/constants";
import { calculateHoroscope } from "../src/lib/horoscope-fill";
import { computeCompletionScore } from "../src/lib/matching";
import { deletePhotos, storePhoto } from "../src/lib/storage";

const prisma = new PrismaClient();
const DOMAIN = "demo.sutra.example";
const COUNT = 100;

// Small seeded generator, so every run draws the same people.
let state = 20261225;
const rand = () => {
  state = (state * 1664525 + 1013904223) >>> 0;
  return state / 4294967296;
};
const pick = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];
const chance = (p: number) => rand() < p;
const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));

// A second, separate draw for values added after the first hundred people were made. It depends
// only on the person's number, so it never shifts the main generator: every run still draws the
// same names, ages and photos as before.
const drawFor = (n: number, salt: number) => {
  let x = (Math.imul(n, 2654435761) ^ Math.imul(salt, 40503)) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
};
const BANDS = ["00:00-04:00", "04:00-08:00", "08:00-12:00", "12:00-16:00", "16:00-20:00", "20:00-24:00"];

interface Pack {
  religion: string;
  communities: string[];
  tongue: string;
  cities: string[];
  men: string[];
  women: string[];
  surnames: string[];
  diets: string[];
  gotras?: string[];
  weight: number;
}

const PACKS: Pack[] = [
  { religion: "Hindu", communities: ["Punjabi", "Khatri"], tongue: "Punjabi", cities: ["Delhi NCR", "Chandigarh", "Amritsar", "Ludhiana"], men: ["Rohan", "Karan", "Aditya", "Varun", "Sahil", "Nikhil"], women: ["Simran", "Ananya", "Kriti", "Tanya", "Isha", "Mehak"], surnames: ["Malhotra", "Kapoor", "Khanna", "Sethi", "Chopra", "Arora"], diets: ["Vegetarian", "Non-Vegetarian", "Eggetarian"], gotras: ["Bharadwaj", "Kashyap", "Vats"], weight: 12 },
  { religion: "Sikh", communities: ["Jat", "Ramgarhia", "Khatri"], tongue: "Punjabi", cities: ["Chandigarh", "Amritsar", "Ludhiana", "Delhi NCR"], men: ["Harpreet", "Gurpreet", "Manpreet", "Jaspreet", "Amanjot"], women: ["Harleen", "Jasleen", "Navneet", "Gurleen", "Prabhjot"], surnames: ["Singh Sandhu", "Singh Gill", "Kaur Dhillon", "Singh Bajwa", "Kaur Sidhu"], diets: ["Vegetarian", "Non-Vegetarian"], weight: 8 },
  { religion: "Hindu", communities: ["Brahmin", "Kayastha", "Rajput", "Yadav"], tongue: "Hindi", cities: ["Lucknow", "Delhi NCR", "Kanpur", "Varanasi", "Patna", "Bhopal", "Indore"], men: ["Abhishek", "Saurabh", "Ankit", "Prateek", "Vivek", "Shubham"], women: ["Shreya", "Pooja", "Neha", "Divya", "Aditi", "Swati"], surnames: ["Mishra", "Srivastava", "Tiwari", "Singh Chauhan", "Shukla", "Yadav", "Pandey"], diets: ["Vegetarian", "Eggetarian", "Non-Vegetarian"], gotras: ["Shandilya", "Kashyap", "Bharadwaj", "Gautam"], weight: 16 },
  { religion: "Hindu", communities: ["Agarwal", "Baniya"], tongue: "Hindi", cities: ["Jaipur", "Delhi NCR", "Indore", "Kolkata"], men: ["Mayank", "Harsh", "Kunal", "Rishabh", "Tushar"], women: ["Khushi", "Payal", "Ritika", "Sakshi", "Nidhi"], surnames: ["Agarwal", "Goyal", "Mittal", "Bansal", "Jindal", "Garg"], diets: ["Vegetarian"], gotras: ["Garg", "Goyal", "Bansal", "Mittal"], weight: 9 },
  { religion: "Hindu", communities: ["Maratha", "Brahmin"], tongue: "Marathi", cities: ["Pune", "Mumbai", "Nagpur", "Nashik"], men: ["Omkar", "Siddharth", "Aniket", "Tejas", "Sanket"], women: ["Rutuja", "Sayali", "Mrunal", "Gauri", "Tanvi"], surnames: ["Kulkarni", "Deshmukh", "Patil", "Joshi", "Jadhav", "Shinde"], diets: ["Vegetarian", "Non-Vegetarian", "Eggetarian"], gotras: ["Kaushik", "Atri", "Vasishtha"], weight: 12 },
  { religion: "Hindu", communities: ["Patel", "Gujarati"], tongue: "Gujarati", cities: ["Ahmedabad", "Surat", "Vadodara", "Mumbai"], men: ["Jay", "Dhruv", "Parth", "Hardik", "Mihir"], women: ["Krupa", "Dhwani", "Hetal", "Riddhi", "Janvi"], surnames: ["Patel", "Shah", "Mehta", "Desai", "Trivedi"], diets: ["Vegetarian"], weight: 9 },
  { religion: "Jain", communities: ["Shwetambar", "Digambar"], tongue: "Hindi", cities: ["Jaipur", "Mumbai", "Indore", "Ahmedabad"], men: ["Arihant", "Yash", "Naman", "Chirag"], women: ["Palak", "Muskan", "Ayushi", "Charvi"], surnames: ["Jain", "Shah", "Kothari", "Bafna"], diets: ["Jain", "Vegetarian"], weight: 5 },
  { religion: "Hindu", communities: ["Iyer", "Iyengar", "Nadar"], tongue: "Tamil", cities: ["Chennai", "Coimbatore", "Madurai", "Bengaluru"], men: ["Karthik", "Arvind", "Vignesh", "Sriram", "Ashwin"], women: ["Lakshmi", "Divya", "Aishwarya", "Priya", "Nivedita"], surnames: ["Iyer", "Subramanian", "Raman", "Krishnan", "Venkatesh"], diets: ["Vegetarian", "Non-Vegetarian"], gotras: ["Bharadwaja", "Kaundinya", "Srivatsa"], weight: 8 },
  { religion: "Hindu", communities: ["Reddy", "Kamma", "Kapu"], tongue: "Telugu", cities: ["Hyderabad", "Visakhapatnam", "Vijayawada", "Bengaluru"], men: ["Sai Kiran", "Vamsi", "Tarun", "Pranav", "Chaitanya"], women: ["Sravani", "Harika", "Keerthi", "Meghana", "Sindhu"], surnames: ["Reddy", "Rao", "Naidu", "Chowdary"], diets: ["Non-Vegetarian", "Vegetarian"], weight: 7 },
  { religion: "Hindu", communities: ["Bengali", "Kayastha", "Brahmin"], tongue: "Bengali", cities: ["Kolkata", "Delhi NCR", "Bengaluru"], men: ["Arnab", "Sourav", "Debanjan", "Rishi"], women: ["Sreeja", "Ishani", "Madhurima", "Tiyasha"], surnames: ["Banerjee", "Mukherjee", "Ghosh", "Sengupta", "Chatterjee"], diets: ["Non-Vegetarian"], weight: 6 },
  { religion: "Muslim", communities: ["Sunni", "Shia"], tongue: "Urdu", cities: ["Hyderabad", "Lucknow", "Delhi NCR", "Mumbai"], men: ["Faizan", "Arsalan", "Zaid", "Imran"], women: ["Zoya", "Ayesha", "Sana", "Alina"], surnames: ["Khan", "Siddiqui", "Ansari", "Qureshi"], diets: ["Non-Vegetarian"], weight: 5 },
  { religion: "Christian", communities: ["Syrian Christian", "Catholic"], tongue: "Malayalam", cities: ["Kochi", "Thiruvananthapuram", "Bengaluru", "Goa"], men: ["Joel", "Alan", "Kevin", "Jerin"], women: ["Anna", "Merin", "Sneha", "Riya"], surnames: ["Thomas", "Mathew", "Varghese", "Fernandes"], diets: ["Non-Vegetarian"], weight: 3 },
];

const JOBS: [string, string[], string[], [number, number]][] = [
  ["B.Tech / B.E.", ["Software Engineer", "Senior Software Engineer", "Product Manager", "Data Engineer", "Civil Engineer"], ["Infosys", "TCS", "Flipkart", "Microsoft", "Larsen & Toubro", "Zoho"], [9, 42]],
  ["M.Tech / M.S.", ["Data Scientist", "Machine Learning Engineer", "Research Engineer"], ["Amazon", "Google", "Adobe", "Samsung R&D"], [18, 55]],
  ["MBA / PGDM", ["Marketing Manager", "Management Consultant", "Investment Analyst", "HR Business Partner"], ["Deloitte", "HDFC Bank", "Hindustan Unilever", "Tata Consultancy Services"], [14, 48]],
  ["MBBS / MD", ["Doctor (General Physician)", "Paediatrician", "Dermatologist", "Resident Doctor"], ["Apollo Hospitals", "AIIMS", "Fortis Healthcare", "Manipal Hospitals"], [12, 40]],
  ["CA / CFA", ["Chartered Accountant", "Finance Manager", "Audit Manager"], ["KPMG", "EY", "ICICI Bank", "Own practice"], [12, 36]],
  ["LLB / LLM", ["Lawyer", "Corporate Counsel"], ["Cyril Amarchand Mangaldas", "High Court practice", "Khaitan & Co"], [8, 30]],
  ["B.Des / M.Des", ["UX Designer", "Architect", "Fashion Designer"], ["Titan", "Studio practice", "Swiggy"], [7, 24]],
  ["B.Sc / M.Sc", ["Research Scientist", "Biotech Analyst", "Lecturer"], ["Biocon", "ISRO", "Dr. Reddy's Laboratories"], [6, 22]],
  ["B.Com / M.Com", ["Bank Officer", "Business Owner", "Accounts Manager"], ["State Bank of India", "Family business", "Axis Bank"], [6, 28]],
  ["BA / MA", ["Teacher", "Journalist", "Civil Servant", "Content Strategist"], ["Delhi Public School", "The Hindu", "Government of India"], [5, 20]],
  ["B.Ed / M.Ed", ["School Teacher", "Academic Coordinator"], ["Kendriya Vidyalaya", "Podar International School"], [4, 12]],
  ["BDS / MDS", ["Dentist", "Orthodontist"], ["Own clinic", "Clove Dental"], [7, 22]],
];

const FATHER = ["Retired bank manager", "Businessman", "Government officer", "Doctor", "Retired army officer", "Professor", "Farmer and landowner", "Chartered accountant", "Engineer with BHEL", "Shop owner"];
const MOTHER = ["Homemaker", "School teacher", "Doctor", "Homemaker", "Bank officer", "Runs a boutique", "Professor", "Homemaker"];
const HOBBIES = ["Cooking", "Travel", "Reading", "Badminton", "Yoga", "Photography", "Classical music", "Trekking", "Cricket", "Painting", "Gardening", "Running", "Films", "Volunteering", "Baking", "Dance"];
const OPENERS = [
  "I'm an easy-going person who values family, honesty and a good sense of humour.",
  "Friends describe me as calm, dependable and always up for a plan.",
  "I grew up in a close family and that shapes most of what I look for.",
  "I care about my work, but evenings and weekends belong to the people I love.",
  "I'm curious, a little bookish, and happiest around good food and good conversation.",
];
const PARENT_OPENERS = [
  "We are looking for a suitable match for our {child}. {They} is caring, well educated and close to the family.",
  "Our {child} is sincere, independent and respectful of elders. We are a simple, well-settled family.",
];
const CLOSERS = [
  "Looking for someone kind and grounded, who wants to build a life as equals.",
  "I'd like a partner who values both career and home, and laughs easily.",
  "Hoping to meet someone thoughtful, with whom conversation comes naturally.",
  "Family matters to me, and I'd like a partner who feels the same way.",
];
const TONES = ["#be123c", "#1d4ed8", "#0f766e", "#7e22ce", "#b45309", "#0e7490", "#9d174d", "#4338ca"];
const SKIN = ["#f1c9a5", "#e3b089", "#d19a6c", "#bb7f52", "#a36a40", "#8a5632"];
const HAIR = ["#17110d", "#241812", "#2e1d14", "#3a2619"];
const CLOTHES = ["#7a1f4f", "#1f4e79", "#0f6b5c", "#8a5a12", "#5b2a86", "#a3312c", "#2f3e56", "#c2185b", "#00695c", "#ad1457"];
const BACKDROPS: [string, string][] = [["#f6e7d8", "#e8c9a9"], ["#dfeaf3", "#b9cfe2"], ["#e6efe2", "#c2d8bb"], ["#f3e3ee", "#dcbfd4"], ["#f4ecd6", "#e2cf9d"], ["#e4e6f4", "#c3c8e6"]];

interface Look {
  female: boolean;
  skin: string;
  hair: string;
  turban: string | null;
  beard: boolean;
  glasses: boolean;
  bindi: boolean;
  longHair: boolean;
}

/** A drawn portrait: head and shoulders in front of a soft backdrop. Not a photograph of anyone. */
function portrait(look: Look, clothes: string, backdrop: [string, string], variant: number): string {
  const { skin, hair } = look;
  const shade = "#00000022";
  const cx = 600 + (variant ? -30 : 0);
  const hairBack = look.female && look.longHair
    ? `<path d="M${cx - 215} 560 C${cx - 250} 250 ${cx + 250} 250 ${cx + 215} 560 L${cx + 250} 1060 Q${cx} 1130 ${cx - 250} 1060 Z" fill="${hair}"/>`
    : "";
  const hairTop = look.turban
    ? `<path d="M${cx - 215} 520 C${cx - 235} 250 ${cx + 235} 250 ${cx + 215} 520 Q${cx + 110} 455 ${cx} 500 Q${cx - 110} 455 ${cx - 215} 520 Z" fill="${look.turban}"/><path d="M${cx - 200} 470 Q${cx} 300 ${cx + 200} 470" fill="none" stroke="#ffffff33" stroke-width="10"/>`
    : look.female
      ? `${look.longHair ? "" : `<circle cx="${cx}" cy="335" r="92" fill="${hair}"/>`}<path d="M${cx - 202} 650 C${cx - 245} 270 ${cx + 245} 270 ${cx + 202} 650 C${cx + 185} 545 ${cx + 95} 468 ${cx - 15} 470 C${cx - 115} 476 ${cx - 185} 548 ${cx - 202} 650 Z" fill="${hair}"/>`
      : `<path d="M${cx - 197} 610 C${cx - 240} 285 ${cx + 240} 285 ${cx + 197} 610 C${cx + 188} 528 ${cx + 120} 478 ${cx + 10} 492 C${cx - 115} 480 ${cx - 186} 528 ${cx - 197} 610 Z" fill="${hair}"/>`;
  const beard = look.beard
    ? `<path d="M${cx - 165} 640 Q${cx - 150} 860 ${cx} 880 Q${cx + 150} 860 ${cx + 165} 640 Q${cx + 110} 760 ${cx} 760 Q${cx - 110} 760 ${cx - 165} 640 Z" fill="${hair}" opacity="0.92"/>`
    : "";
  const glasses = look.glasses
    ? `<g fill="none" stroke="#2b2b2b" stroke-width="9"><rect x="${cx - 145}" y="585" width="110" height="80" rx="26"/><rect x="${cx + 35}" y="585" width="110" height="80" rx="26"/><path d="M${cx - 35} 620 H${cx + 35}"/></g>`
    : "";
  const bindi = look.bindi ? `<circle cx="${cx}" cy="545" r="11" fill="#b3122a"/>` : "";
  const earrings = look.female ? `<circle cx="${cx - 188}" cy="705" r="14" fill="#e0b040"/><circle cx="${cx + 188}" cy="705" r="14" fill="#e0b040"/>` : "";
  const collar = look.female
    ? `<path d="M${cx - 150} 1010 Q${cx} 1130 ${cx + 150} 1010 L${cx + 120} 985 Q${cx} 1075 ${cx - 120} 985 Z" fill="#e0b040"/>`
    : `<path d="M${cx - 120} 985 L${cx} 1120 L${cx + 120} 985 L${cx + 60} 960 L${cx} 1040 L${cx - 60} 960 Z" fill="#ffffffdd"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500" viewBox="120 170 960 1200">
  <defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${backdrop[0]}"/><stop offset="1" stop-color="${backdrop[1]}"/></linearGradient>
  <radialGradient id="v" cx="0.5" cy="0.42" r="0.75"><stop offset="0.55" stop-color="#00000000"/><stop offset="1" stop-color="#00000030"/></radialGradient></defs>
  <rect width="1200" height="1500" fill="url(#b)"/>
  <circle cx="${variant ? 950 : 240}" cy="300" r="260" fill="#ffffff2e"/>
  ${hairBack}
  <path d="M${cx - 480} 1500 C${cx - 470} 1150 ${cx - 300} 1030 ${cx - 120} 985 L${cx + 120} 985 C${cx + 300} 1030 ${cx + 470} 1150 ${cx + 480} 1500 Z" fill="${clothes}"/>
  <path d="M${cx - 95} 820 H${cx + 95} V1000 Q${cx} 1075 ${cx - 95} 1000 Z" fill="${skin}"/>
  <path d="M${cx - 95} 880 Q${cx} 960 ${cx + 95} 880 V930 Q${cx} 1000 ${cx - 95} 930 Z" fill="${shade}"/>
  ${collar}
  <ellipse cx="${cx - 190}" cy="650" rx="30" ry="48" fill="${skin}"/><ellipse cx="${cx + 190}" cy="650" rx="30" ry="48" fill="${skin}"/>
  <path d="M${cx - 185} 590 C${cx - 185} 380 ${cx + 185} 380 ${cx + 185} 590 C${cx + 185} 760 ${cx + 90} 880 ${cx} 880 C${cx - 90} 880 ${cx - 185} 760 ${cx - 185} 590 Z" fill="${skin}"/>
  ${beard}
  <path d="M${cx - 130} 580 Q${cx - 90} 555 ${cx - 45} 578" fill="none" stroke="${hair}" stroke-width="13" stroke-linecap="round"/>
  <path d="M${cx + 45} 578 Q${cx + 90} 555 ${cx + 130} 580" fill="none" stroke="${hair}" stroke-width="13" stroke-linecap="round"/>
  <ellipse cx="${cx - 88}" cy="628" rx="22" ry="16" fill="#fff"/><ellipse cx="${cx + 88}" cy="628" rx="22" ry="16" fill="#fff"/>
  <circle cx="${cx - 88}" cy="630" r="12" fill="#2a1a12"/><circle cx="${cx + 88}" cy="630" r="12" fill="#2a1a12"/>
  <path d="M${cx - 8} 640 Q${cx - 26} 720 ${cx} 730 Q${cx + 22} 728 ${cx + 20} 715" fill="none" stroke="${shade}" stroke-width="10" stroke-linecap="round"/>
  <path d="M${cx - 62} 780 Q${cx} ${look.beard ? 815 : 835} ${cx + 62} 780" fill="none" stroke="${look.female ? "#a8324a" : "#7a3b33"}" stroke-width="${look.female ? 16 : 12}" stroke-linecap="round"/>
  ${hairTop}${bindi}${earrings}${glasses}
  <rect width="1200" height="1500" fill="url(#v)"/>
</svg>`;
}

async function addPhoto(candidateId: string, svg: string, order: number) {
  const photoId = `demo${randomBytes(8).toString("hex")}`;
  const original = await sharp(Buffer.from(svg)).resize(1200, 1500).webp({ quality: 82 }).toBuffer();
  const preview = await sharp(original).resize(480, 640, { fit: "cover" }).blur(28).webp({ quality: 45 }).toBuffer();
  const pathname = `profiles/${candidateId}/${photoId}.webp`;
  const previewPath = `profiles/${candidateId}/${photoId}-preview.webp`;
  await storePhoto(pathname, original, "image/webp");
  await storePhoto(previewPath, preview, "image/webp");
  await prisma.candidatePhoto.create({ data: { candidateId, pathname, previewPath, sortOrder: order, isPrimary: order === 0 } });
}

function born(age: number): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - age);
  d.setUTCMonth(between(0, 11), between(1, 28));
  if (d > new Date(Date.now() - age * 365.25 * 86_400_000)) d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
}

async function remove() {
  const users = await prisma.user.findMany({ where: { email: { endsWith: `@${DOMAIN}` } }, select: { id: true, candidate: { select: { photos: { select: { pathname: true, previewPath: true, thumbPath: true } } } } } });
  const paths = users.flatMap((u) => u.candidate?.photos.flatMap((p) => [p.pathname, p.previewPath, ...(p.thumbPath ? [p.thumbPath] : [])]) ?? []);
  for (let i = 0; i < paths.length; i += 100) await deletePhotos(paths.slice(i, i + 100));
  const { count } = await prisma.user.deleteMany({ where: { email: { endsWith: `@${DOMAIN}` } } });
  console.log(`Removed ${count} demonstration members and ${paths.length} stored photo files.`);
}

async function add() {
  const bag = PACKS.flatMap((p) => Array.from({ length: p.weight }, () => p));
  for (const p of PACKS) {
    const bad = [!RELIGIONS.includes(p.religion) && p.religion, !MOTHER_TONGUES.includes(p.tongue) && p.tongue, ...p.communities.filter((c) => !(COMMUNITIES_BY_RELIGION[p.religion] ?? []).includes(c)), ...p.cities.filter((c) => !CITY_STATE[c])].filter(Boolean);
    if (bad.length) throw new Error(`Values not in the app's lists: ${bad.join(", ")}`);
  }
  const passwordHash = await bcrypt.hash(randomBytes(24).toString("hex"), 10); // nobody knows it: no sign-in
  let added = 0;
  let photos = 0;
  for (let n = 1; n <= COUNT; n++) {
    // Every random choice happens before the "already there" check, so reruns draw the same people.
    const female = n % 2 === 0;
    const pack = pick(bag);
    const first = pick(female ? pack.women : pack.men);
    let surname = pick(pack.surnames);
    if (pack.religion === "Sikh") surname = surname.replace(/^(Singh|Kaur)/, female ? "Kaur" : "Singh");
    const fullName = `${first} ${surname}`;
    const age = female ? between(23, 33) : between(25, 36);
    const [education, roles, firms, pay] = pick(JOBS);
    if (!EDUCATIONS.includes(education)) throw new Error(`Unknown education ${education}`);
    const profession = pick(roles);
    const role = `${/^[aeiou]/i.test(profession) ? "an" : "a"} ${profession.toLowerCase()}`;
    const company = chance(0.85) ? pick(firms) : null;
    const income = Math.round(between(pay[0], pay[1]) * (age > 30 ? 1.25 : 1));
    const city = pick(pack.cities);
    const byParent = chance(0.3);
    const child = female ? "daughter" : "son";
    const about = byParent
      ? `${pick(PARENT_OPENERS).replace("{child}", child).replace("{They}", female ? "She" : "He")} ${first} works as ${role} in ${city}. ${pick(CLOSERS).replace(/^I'd like/, female ? "She would like" : "He would like").replace(/^Looking for/, "We are looking for").replace(/^Hoping to meet/, "We hope to meet").replace("Family matters to me, and I'd like", "Family matters to us, and we would like")}`
      : `${pick(OPENERS)} I work as ${role} in ${city}${company && !/Own|Family|practice/.test(company) ? ` with ${company}` : ""}. ${pick(CLOSERS)}`;
    const hobbies = Array.from(new Set([pick(HOBBIES), pick(HOBBIES), pick(HOBBIES), pick(HOBBIES)])).slice(0, between(2, 4));
    const horoscope = ["Hindu", "Jain"].includes(pack.religion) && chance(0.7);
    const look: Look = { female, skin: pick(SKIN), hair: pick(HAIR), turban: !female && pack.religion === "Sikh" && chance(0.75) ? pick(CLOTHES) : null, beard: !female && (pack.religion === "Sikh" || chance(0.35)), glasses: chance(0.25), bindi: female && pack.religion === "Hindu" && chance(0.45), longHair: chance(0.8) };
    const photoCount = chance(0.12) ? 0 : chance(0.35) ? 2 : 1;
    const svgs = Array.from({ length: photoCount }, (_, i) => portrait(look, pick(CLOTHES), pick(BACKDROPS), i));
    const maritalStatus = chance(0.92) ? "Never Married" : pick(["Divorced", "Widowed"]);
    // The answer to "Do you know the time of birth?". Members with a birth time know it exactly.
    // The rest are spread over the other three answers, with "We do not use horoscopes" common
    // where families usually do not.
    const usesHoroscopes = ["Hindu", "Jain", "Sikh"].includes(pack.religion);
    const lot = drawFor(n, 1);
    const birthTimeStatus = horoscope ? "EXACT" : lot < (usesHoroscopes ? 0.2 : 0.8) ? "NOT_USED" : lot < (usesHoroscopes ? 0.6 : 0.9) ? "UNKNOWN" : "ROUGH";
    const data = {
      fullName,
      gender: female ? "Female" : "Male",
      dateOfBirth: born(age),
      heightCm: female ? between(150, 170) : between(165, 186),
      maritalStatus,
      // Asked only of people who were married before.
      children: maritalStatus === "Never Married" ? null : drawFor(n, 2) < 0.7 ? "NONE" : drawFor(n, 3) < 0.6 ? "WITH_ME" : "ELSEWHERE",
      religion: pack.religion,
      community: pick(pack.communities),
      motherTongue: pack.tongue,
      city,
      state: CITY_STATE[city],
      country: "India",
      education,
      college: chance(0.6) ? pick(["Delhi University", "IIT Bombay", "Savitribai Phule Pune University", "Anna University", "NMIMS Mumbai", "BITS Pilani", "Osmania University", "Jadavpur University", "Manipal Academy", "Panjab University"]) : null,
      profession,
      company,
      annualIncomeLakhs: income,
      familyType: chance(0.65) ? "Nuclear" : "Joint",
      familyValues: pick(["Traditional", "Moderate", "Moderate", "Liberal"]),
      fatherOccupation: chance(0.85) ? pick(FATHER) : null,
      motherOccupation: chance(0.85) ? pick(MOTHER) : null,
      siblingsCount: between(0, 3),
      diet: pick(pack.diets),
      drinking: pick(["No", "No", "Occasionally"]),
      smoking: chance(0.93) ? "No" : "Occasionally",
      about,
      hobbies: JSON.stringify(hobbies),
      managedByLabel: byParent ? "Parent" : chance(0.1) ? "Sibling" : "Self",
      gotra: horoscope && pack.gotras ? pick(pack.gotras) : null,
      birthTimeStatus,
      birthTime: horoscope ? `${String(between(0, 23)).padStart(2, "0")}:${String(between(0, 59)).padStart(2, "0")}` : null,
      // The part of the day, for a rough time only.
      birthTimeBand: birthTimeStatus === "ROUGH" ? BANDS[Math.floor(drawFor(n, 4) * BANDS.length)] : null,
      birthPlace: horoscope ? pick(pack.cities) : null,
      shareHoroscope: horoscope && chance(0.85),
      contactPhone: `+91 90000 ${String(10000 + n).slice(-5)}`,
      blurPhotos: female && chance(0.25),
      avatarTone: pick(TONES),
      verificationStatus: chance(0.7) ? "VERIFIED" : "PENDING",
      visibleToBureaus: chance(0.8),
    };
    const daysAgo = pick([0, 0, 0, 1, 2, 3, 5, 6, 9, 15, 40]);
    const joined = between(3, 200);
    const email = `demo.${String(n).padStart(3, "0")}@${DOMAIN}`;
    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) continue;

    const created = new Date(Date.now() - joined * 86_400_000);
    const { data: stars } = await calculateHoroscope(data);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName,
        role: "USER",
        createdAt: created,
        candidate: {
          create: {
            ...data,
            ...stars,
            profileCode: `SUT-D${String(n).padStart(4, "0")}`,
            completionScore: computeCompletionScore({ ...data, onboardedAt: created }, svgs.length),
            onboardedAt: created,
            // Demonstration members count as confirmed, so they never meet the "check these details" screen.
            detailsConfirmedAt: created,
            createdAt: created,
            lastActiveAt: new Date(Date.now() - daysAgo * 86_400_000 - between(0, 20) * 3_600_000),
            preference: {
              create: {
                gender: female ? "Male" : "Female",
                minAge: female ? Math.max(21, age - 1) : Math.max(18, age - 7),
                maxAge: female ? age + 7 : age + 1,
                religions: JSON.stringify(chance(0.7) ? [pack.religion] : []),
                cities: JSON.stringify(chance(0.3) ? [city] : []),
              },
            },
          },
        },
      },
      select: { candidate: { select: { id: true } } },
    });
    for (let i = 0; i < svgs.length; i++) await addPhoto(user.candidate!.id, svgs[i], i);
    added++;
    photos += svgs.length;
    if (added % 20 === 0) console.log(`  ${added} added…`);
  }
  console.log(`Added ${added} demonstration members with ${photos} photos (${COUNT - added} were already there).`);
}

(process.argv.includes("--remove") ? remove() : add())
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

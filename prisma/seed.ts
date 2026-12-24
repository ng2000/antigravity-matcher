import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { calculateHoroscope } from "../src/lib/horoscope-fill";
import { computeCompletionScore } from "../src/lib/matching";
import { assertLocalDatabase } from "./local-db-guard";

const prisma = new PrismaClient();

async function main() {
  assertLocalDatabase();

  const seedPassword = process.env.DEMO_SEED_PASSWORD;
  if (!seedPassword || seedPassword.length < 12) {
    throw new Error("Set DEMO_SEED_PASSWORD to a local-only password of at least 12 characters.");
  }

  console.log("Seeding Sutra Matchmaking Platform...");

  const passwordHash = await bcrypt.hash(seedPassword, 10);

  // Clean existing seed data safely in dependency order
  await prisma.auditLog.deleteMany();
  await prisma.report.deleteMany();
  await prisma.message.deleteMany();
  await prisma.block.deleteMany();
  await prisma.pass.deleteMany();
  await prisma.rateLimit.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.supportRequest.deleteMany();
  await prisma.pushSubscription.deleteMany();
  await prisma.bureauNote.deleteMany();
  await prisma.shortlist.deleteMany();
  await prisma.interest.deleteMany();
  await prisma.partnerPreference.deleteMany();
  await prisma.session.deleteMany();
  await prisma.candidateProfile.deleteMany();
  await prisma.bureauProfile.deleteMany();
  await prisma.user.deleteMany();

  // 1. Admin
  const admin = await prisma.user.create({
    data: {
      email: "admin@sutra.app",
      phone: "+91 98100 00001",
      passwordHash,
      fullName: "Meera Nair (Platform Admin)",
      role: "ADMIN",
      emailVerified: true,
      phoneVerified: true,
    },
  });

  // 2. Marriage Bureaus
  const bureauUser1 = await prisma.user.create({
    data: {
      email: "bureau@sutra.app",
      phone: "+91 98111 22334",
      passwordHash,
      fullName: "Rajesh Malhotra",
      role: "BUREAU",
      emailVerified: true,
      phoneVerified: true,
    },
  });

  const bureau1 = await prisma.bureauProfile.create({
    data: {
      userId: bureauUser1.id,
      businessName: "Vivah Connect Bureau",
      licenseNumber: "DL-MB-2023-418",
      city: "Delhi NCR",
      state: "Delhi",
      description:
        "Trusted family-run matchmaking bureau specializing in educated North Indian professionals and NRI families since 2012.",
      contactPhone: "+91 98111 22334",
      contactEmail: "bureau@sutra.app",
      approvalStatus: "APPROVED",
      planTier: "AGENCY_PRO",
    },
  });

  const bureauUser2 = await prisma.user.create({
    data: {
      email: "sharma.matrimony@sutra.app",
      phone: "+91 98200 44556",
      passwordHash,
      fullName: "Sunita Sharma",
      role: "BUREAU",
      emailVerified: true,
      phoneVerified: true,
    },
  });

  const bureau2 = await prisma.bureauProfile.create({
    data: {
      userId: bureauUser2.id,
      businessName: "Kalyanam Heritage Matchmakers",
      licenseNumber: "MH-MB-2025-889",
      city: "Mumbai",
      state: "Maharashtra",
      description:
        "Curated introductions for Gujarati, Maratha, and South Indian families across Mumbai and Pune.",
      contactPhone: "+91 98200 44556",
      contactEmail: "sharma.matrimony@sutra.app",
      approvalStatus: "PENDING",
      planTier: "STARTER",
    },
  });

  // 3. End Users + Candidate Profiles
  const candidateSeeds = [
    {
      email: "user@sutra.app",
      code: "SUT-1001",
      fullName: "Aarav Verma",
      gender: "Male",
      dob: "1996-04-12",
      heightCm: 178,
      maritalStatus: "Never Married",
      religion: "Hindu",
      community: "Kayastha",
      motherTongue: "Hindi",
      city: "Delhi NCR",
      state: "Delhi",
      education: "B.Tech / B.E.",
      college: "IIT Delhi",
      profession: "Product Manager",
      company: "Zomato",
      annualIncomeLakhs: 38,
      familyType: "Nuclear",
      familyValues: "Moderate",
      fatherOccupation: "Retired Civil Servant",
      motherOccupation: "College Professor",
      siblingsCount: 1,
      diet: "Vegetarian",
      drinking: "Occasionally",
      smoking: "No",
      about:
        "Warm, curious, and family-oriented product manager who loves weekend hikes, specialty coffee, and old Hindi classics. Looking for an empathetic partner who values both career and family.",
      hobbies: ["Trekking", "Coffee", "Photography", "Reading"],
      avatarTone: "#1d4ed8",
      phone: "+91 98101 11223",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Self",
      managedByBureauId: null as string | null,
      createUser: true,
    },
    {
      email: "ananya.kapoor@sutra.app",
      code: "SUT-1002",
      fullName: "Ananya Kapoor",
      gender: "Female",
      dob: "1998-08-22",
      heightCm: 164,
      maritalStatus: "Never Married",
      religion: "Hindu",
      community: "Punjabi",
      motherTongue: "Punjabi",
      city: "Delhi NCR",
      state: "Delhi",
      education: "MBA / PGDM",
      college: "IIM Lucknow",
      profession: "Strategy Consultant",
      company: "Bain & Company",
      annualIncomeLakhs: 32,
      familyType: "Nuclear",
      familyValues: "Moderate",
      fatherOccupation: "Chartered Accountant",
      motherOccupation: "Interior Designer",
      siblingsCount: 1,
      diet: "Vegetarian",
      drinking: "Occasionally",
      smoking: "No",
      about:
        "Ambitious yet grounded consultant based in Gurugram. Enjoy classical dance, travel journals, and Sunday family lunches. Hoping to meet someone kind, witty, and emotionally mature.",
      hobbies: ["Travel", "Classical Dance", "Cooking", "Running"],
      avatarTone: "#be123c",
      phone: "+91 98102 33445",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Self",
      managedByBureauId: null,
      createUser: true,
    },
    {
      email: "rohan.deshmukh@sutra.app",
      code: "SUT-1003",
      fullName: "Rohan Deshmukh",
      gender: "Male",
      dob: "1995-01-19",
      heightCm: 180,
      maritalStatus: "Never Married",
      religion: "Hindu",
      community: "Maratha",
      motherTongue: "Marathi",
      city: "Mumbai",
      state: "Maharashtra",
      education: "M.Tech / M.S.",
      college: "Stanford University",
      profession: "AI Research Engineer",
      company: "Google",
      annualIncomeLakhs: 65,
      familyType: "Nuclear",
      familyValues: "Liberal",
      fatherOccupation: "Structural Engineer",
      motherOccupation: "Pediatrician",
      siblingsCount: 0,
      diet: "Non-Vegetarian",
      drinking: "Occasionally",
      smoking: "No",
      about:
        "Recently moved back to Mumbai after grad school. I enjoy jazz, cycling along Marine Drive, and cooking Thai food. Looking for a partner with curiosity and a strong sense of humor.",
      hobbies: ["Cycling", "Jazz", "Cooking", "Chess"],
      avatarTone: "#0f766e",
      phone: "+91 98201 55667",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Parent",
      managedByBureauId: null,
      createUser: true,
    },
    {
      email: "diya.mehta@sutra.app",
      code: "SUT-1004",
      fullName: "Diya Mehta",
      gender: "Female",
      dob: "1997-11-05",
      heightCm: 162,
      maritalStatus: "Never Married",
      religion: "Jain",
      community: "Gujarati",
      motherTongue: "Gujarati",
      city: "Mumbai",
      state: "Maharashtra",
      education: "CA / CFA",
      college: "HR College, Mumbai",
      profession: "Investment Banker",
      company: "Kotak Mahindra Capital",
      annualIncomeLakhs: 28,
      familyType: "Joint",
      familyValues: "Traditional",
      fatherOccupation: "Textile Business",
      motherOccupation: "Homemaker",
      siblingsCount: 2,
      diet: "Jain",
      drinking: "No",
      smoking: "No",
      about:
        "Strong believer in balancing modern ambition with timeless family values. Love hosting festive dinners, yoga mornings, and exploring art galleries.",
      hobbies: ["Yoga", "Art Galleries", "Baking", "Music"],
      avatarTone: "#6d28d9",
      phone: "+91 98202 77889",
      visibleToBureaus: true,
      blurPhotos: true,
      hideContactInfo: true,
      managedByLabel: "Parent",
      managedByBureauId: null,
      createUser: true,
    },
    {
      email: "kabir.singh@sutra.app",
      code: "SUT-1005",
      fullName: "Kabir Singh Gill",
      gender: "Male",
      dob: "1994-06-30",
      heightCm: 183,
      maritalStatus: "Never Married",
      religion: "Sikh",
      community: "Jat",
      motherTongue: "Punjabi",
      city: "Chandigarh",
      state: "Punjab",
      education: "MBBS / MD",
      college: "PGIMER Chandigarh",
      profession: "Cardiology Resident",
      company: "Fortis Hospital",
      annualIncomeLakhs: 24,
      familyType: "Joint",
      familyValues: "Traditional",
      fatherOccupation: "Army Officer (Retd.)",
      motherOccupation: "School Principal",
      siblingsCount: 1,
      diet: "Vegetarian",
      drinking: "No",
      smoking: "No",
      about:
        "Dedicated physician who deeply values integrity, fitness, and close-knit family bonds. Passionate about cricket, long drives in Himachal, and volunteering at health camps.",
      hobbies: ["Cricket", "Road Trips", "Fitness", "Volunteering"],
      avatarTone: "#b45309",
      phone: "+91 98140 12345",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Parent",
      managedByBureauId: null,
      createUser: true,
    },
    {
      email: "priya.nair@sutra.app",
      code: "SUT-1006",
      fullName: "Priya Menon",
      gender: "Female",
      dob: "1996-02-14",
      heightCm: 166,
      maritalStatus: "Never Married",
      religion: "Hindu",
      community: "Nair",
      motherTongue: "Malayalam",
      city: "Bengaluru",
      state: "Karnataka",
      education: "B.Des / M.Des",
      college: "NID Ahmedabad",
      profession: "Staff UX Designer",
      company: "Atlassian",
      annualIncomeLakhs: 40,
      familyType: "Nuclear",
      familyValues: "Liberal",
      fatherOccupation: "Bank Executive",
      motherOccupation: "Carnatic Vocalist",
      siblingsCount: 1,
      diet: "Eggetarian",
      drinking: "Occasionally",
      smoking: "No",
      about:
        "Design thinker, indie bookstore regular, and amateur potter in Indiranagar. Looking for an open-minded, creative partner who loves meaningful conversations.",
      hobbies: ["Pottery", "Reading", "Indie Films", "Filter Coffee"],
      avatarTone: "#0369a1",
      phone: "+91 98450 99881",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Self",
      managedByBureauId: null,
      createUser: true,
    },
    {
      email: "vikram.reddy@sutra.app",
      code: "SUT-1007",
      fullName: "Vikram Reddy",
      gender: "Male",
      dob: "1995-09-10",
      heightCm: 177,
      maritalStatus: "Never Married",
      religion: "Hindu",
      community: "Reddy",
      motherTongue: "Telugu",
      city: "Hyderabad",
      state: "Telangana",
      education: "MBA / PGDM",
      college: "ISB Hyderabad",
      profession: "Startup Founder",
      company: "AgriPulse Labs",
      annualIncomeLakhs: 45,
      familyType: "Nuclear",
      familyValues: "Moderate",
      fatherOccupation: "Business Owner",
      motherOccupation: "Homemaker",
      siblingsCount: 1,
      diet: "Non-Vegetarian",
      drinking: "No",
      smoking: "No",
      about:
        "Building sustainable agri-tech from Hyderabad. Big badminton enthusiast and proud dog parent. Seeking a partner who is optimistic, independent, and warm.",
      hobbies: ["Badminton", "Startups", "Pets", "Podcasts"],
      avatarTone: "#7c2d12",
      phone: "+91 98490 33221",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Self",
      managedByBureauId: null,
      createUser: true,
    },
    {
      email: "ishita.agarwal@sutra.app",
      code: "SUT-1008",
      fullName: "Ishita Agarwal",
      gender: "Female",
      dob: "1997-03-28",
      heightCm: 160,
      maritalStatus: "Never Married",
      religion: "Hindu",
      community: "Agarwal",
      motherTongue: "Hindi",
      city: "Delhi NCR",
      state: "Delhi",
      education: "CA / CFA",
      college: "SRCC, Delhi University",
      profession: "Finance Lead",
      company: "Swiggy",
      annualIncomeLakhs: 26,
      familyType: "Joint",
      familyValues: "Moderate",
      fatherOccupation: "Industrialist",
      motherOccupation: "Boutique Owner",
      siblingsCount: 2,
      diet: "Vegetarian",
      drinking: "No",
      smoking: "No",
      about:
        "Cheerful, organized, and deeply attached to my family. Enjoy painting watercolors, travelling with cousins, and trying regional cuisines.",
      hobbies: ["Painting", "Travel", "Food", "Board Games"],
      avatarTone: "#9f1239",
      phone: "+91 98104 66778",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Parent",
      managedByBureauId: null,
      createUser: true,
    },
    {
      email: "zoya.khan@sutra.app",
      code: "SUT-1009",
      fullName: "Zoya Khan",
      gender: "Female",
      dob: "1996-12-01",
      heightCm: 165,
      maritalStatus: "Never Married",
      religion: "Muslim",
      community: "Sunni",
      motherTongue: "Urdu",
      city: "Lucknow",
      state: "Uttar Pradesh",
      education: "LLB / LLM",
      college: "NLU Delhi",
      profession: "Corporate Counsel",
      company: "Khaitan & Co",
      annualIncomeLakhs: 29,
      familyType: "Nuclear",
      familyValues: "Moderate",
      fatherOccupation: "High Court Advocate",
      motherOccupation: "Literature Teacher",
      siblingsCount: 1,
      diet: "Non-Vegetarian",
      drinking: "No",
      smoking: "No",
      about:
        "Eloquent lawyer with a soft spot for Urdu poetry, heritage architecture, and quiet rainy evenings. Looking for mutual respect, humor, and shared life goals.",
      hobbies: ["Poetry", "History", "Reading", "Cooking"],
      avatarTone: "#0f766e",
      phone: "+91 94150 77665",
      visibleToBureaus: false, // demonstrates user opted out of bureau discovery!
      blurPhotos: true,
      hideContactInfo: true,
      managedByLabel: "Self",
      managedByBureauId: null,
      createUser: true,
    },
    {
      email: "siddharth.kulkarni@sutra.app",
      code: "SUT-1010",
      fullName: "Siddharth Kulkarni",
      gender: "Male",
      dob: "1993-07-17",
      heightCm: 175,
      maritalStatus: "Divorced",
      religion: "Hindu",
      community: "Brahmin",
      motherTongue: "Marathi",
      city: "Pune",
      state: "Maharashtra",
      education: "B.Tech / B.E.",
      college: "COEP Pune",
      profession: "Engineering Manager",
      company: "Stripe",
      annualIncomeLakhs: 52,
      familyType: "Nuclear",
      familyValues: "Liberal",
      fatherOccupation: "Retired Architect",
      motherOccupation: "Botanist",
      siblingsCount: 1,
      diet: "Vegetarian",
      drinking: "Occasionally",
      smoking: "No",
      about:
        "Thoughtful engineering leader starting a fresh chapter with clarity and optimism. Love Sahyadri treks, astronomy, and quiet weekends with family.",
      hobbies: ["Astronomy", "Hiking", "Cycling", "Guitar"],
      avatarTone: "#1d4ed8",
      phone: "+91 98220 44332",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Self",
      managedByBureauId: null,
      createUser: true,
    },
    // Offline bureau-managed clients created by Vivah Connect Bureau
    {
      email: "",
      code: "SUT-1011",
      fullName: "Neha Bhatia",
      gender: "Female",
      dob: "1998-05-14",
      heightCm: 163,
      maritalStatus: "Never Married",
      religion: "Hindu",
      community: "Punjabi",
      motherTongue: "Punjabi",
      city: "Delhi NCR",
      state: "Delhi",
      education: "B.Sc / M.Sc",
      college: "Miranda House, DU",
      profession: "Data Scientist",
      company: "Microsoft",
      annualIncomeLakhs: 30,
      familyType: "Nuclear",
      familyValues: "Moderate",
      fatherOccupation: "VP, HDFC Bank",
      motherOccupation: "Homemaker",
      siblingsCount: 1,
      diet: "Vegetarian",
      drinking: "No",
      smoking: "No",
      about:
        "Registered through Vivah Connect Bureau by parents. Bright, warm, and well-travelled data scientist working in Noida. Family prefers Delhi NCR / Chandigarh based matches.",
      hobbies: ["Baking", "Yoga", "Badminton", "Photography"],
      avatarTone: "#be123c",
      phone: "+91 98111 88771",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Bureau",
      managedByBureauId: bureau1.id,
      createUser: false,
    },
    {
      email: "",
      code: "SUT-1012",
      fullName: "Arjun Malhotra",
      gender: "Male",
      dob: "1995-10-08",
      heightCm: 181,
      maritalStatus: "Never Married",
      religion: "Hindu",
      community: "Khatri",
      motherTongue: "Hindi",
      city: "Jaipur",
      state: "Rajasthan",
      education: "MBA / PGDM",
      college: "SPJIMR Mumbai",
      profession: "Director, Family Hospitality Group",
      company: "Malhotra Heritage Resorts",
      annualIncomeLakhs: 55,
      familyType: "Joint",
      familyValues: "Traditional",
      fatherOccupation: "Hotelier",
      motherOccupation: "Philanthropist",
      siblingsCount: 2,
      diet: "Vegetarian",
      drinking: "Occasionally",
      smoking: "No",
      about:
        "Bureau-verified profile from Jaipur managing boutique heritage properties. Respects traditions while bringing modern hospitality ideas. Looking for a warm, educated partner.",
      hobbies: ["Polo", "Architecture", "Travel", "Golf"],
      avatarTone: "#b45309",
      phone: "+91 98290 55441",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Bureau",
      managedByBureauId: bureau1.id,
      createUser: false,
    },
    {
      email: "",
      code: "SUT-1013",
      fullName: "Simran Kaur",
      gender: "Female",
      dob: "1997-01-25",
      heightCm: 167,
      maritalStatus: "Never Married",
      religion: "Sikh",
      community: "Punjabi",
      motherTongue: "Punjabi",
      city: "Chandigarh",
      state: "Punjab",
      education: "MBBS / MD",
      college: "AIIMS Delhi",
      profession: "Dermatologist",
      company: "Max Healthcare",
      annualIncomeLakhs: 22,
      familyType: "Nuclear",
      familyValues: "Moderate",
      fatherOccupation: "Senior Surgeon",
      motherOccupation: "Obstetrician",
      siblingsCount: 0,
      diet: "Vegetarian",
      drinking: "No",
      smoking: "No",
      about:
        "Compassionate doctor with a calm personality and deep love for music and nature. Family is represented by Vivah Connect Bureau.",
      hobbies: ["Music", "Gardening", "Swimming", "Travel"],
      avatarTone: "#6d28d9",
      phone: "+91 98150 22990",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Bureau",
      managedByBureauId: bureau1.id,
      createUser: false,
    },
    {
      email: "",
      code: "SUT-1014",
      fullName: "Devansh Joshi",
      gender: "Male",
      dob: "1996-11-30",
      heightCm: 176,
      maritalStatus: "Never Married",
      religion: "Hindu",
      community: "Brahmin",
      motherTongue: "Hindi",
      city: "Bengaluru",
      state: "Karnataka",
      education: "M.Tech / M.S.",
      college: "IISc Bengaluru",
      profession: "Principal Software Engineer",
      company: "Amazon",
      annualIncomeLakhs: 58,
      familyType: "Nuclear",
      familyValues: "Moderate",
      fatherOccupation: "Professor",
      motherOccupation: "Writer",
      siblingsCount: 1,
      diet: "Vegetarian",
      drinking: "No",
      smoking: "No",
      about:
        "Calm, analytical, and deeply supportive engineer in Bengaluru. Enjoys classical flute, sci-fi novels, and weekend treks around Coorg.",
      hobbies: ["Flute", "Sci-Fi", "Trekking", "Table Tennis"],
      avatarTone: "#0369a1",
      phone: "+91 99001 44559",
      visibleToBureaus: true,
      blurPhotos: false,
      hideContactInfo: true,
      managedByLabel: "Bureau",
      managedByBureauId: bureau1.id,
      createUser: false,
    },
  ];

  // Birth details for each seeded profile, one of the four answers to "Do you know the time of
  // birth?". Rashi, nakshatra and manglik are never written by hand: they are calculated below,
  // the way the app does on save. The demo member and four brides share an exact time and a
  // listed place, so guna milan can be seen locally; the others cover the remaining answers.
  type SeedBirth = { status: "EXACT" | "ROUGH" | "UNKNOWN" | "NOT_USED"; time?: string; band?: string; place?: string; gotra?: string; share?: boolean };
  const births: Record<string, SeedBirth> = {
    "SUT-1001": { status: "EXACT", time: "06:45", place: "Lucknow, Uttar Pradesh", gotra: "Kashyap", share: true },
    "SUT-1002": { status: "EXACT", time: "14:20", place: "Amritsar, Punjab", share: true },
    "SUT-1003": { status: "ROUGH", band: "04:00-08:00", place: "Pune, Maharashtra" },
    "SUT-1004": { status: "EXACT", time: "09:05", place: "Ahmedabad, Gujarat", share: true },
    "SUT-1005": { status: "UNKNOWN" },
    "SUT-1006": { status: "EXACT", time: "22:40", place: "Kochi, Kerala", gotra: "Bharadwaja", share: true },
    "SUT-1007": { status: "NOT_USED" },
    "SUT-1008": { status: "ROUGH", band: "20:00-24:00" },
    "SUT-1009": { status: "NOT_USED" },
    "SUT-1010": { status: "UNKNOWN", place: "Pune, Maharashtra" },
    "SUT-1011": { status: "EXACT", time: "11:30", place: "New Delhi, Delhi", gotra: "Vats", share: true },
    "SUT-1012": { status: "ROUGH", band: "12:00-16:00", place: "Jaipur, Rajasthan" },
    "SUT-1013": { status: "UNKNOWN" },
    "SUT-1014": { status: "EXACT", time: "05:15", place: "Bengaluru, Karnataka", gotra: "Kaushik", share: false },
  };

  const createdCandidates: Record<string, { id: string; fullName: string }> = {};
  const seededAt = new Date();

  for (const c of candidateSeeds) {
    let userId: string | null = null;
    if (c.createUser) {
      const u = await prisma.user.create({
        data: {
          email: c.email,
          phone: c.phone,
          passwordHash,
          fullName: c.fullName,
          role: "USER",
          emailVerified: true,
          phoneVerified: true,
        },
      });
      userId = u.id;
    }

    const birth = births[c.code];
    const exact = birth.status === "EXACT";
    // Only an exact time is worked out here. A rough or unknown time needs the band calculation,
    // so those profiles start with no rashi or nakshatra, as they would before their first save.
    const stars = exact
      ? (await calculateHoroscope({ dateOfBirth: c.dob, birthTimeStatus: birth.status, birthTime: birth.time, birthPlace: birth.place }, { network: false })).data
      : { rashi: null, nakshatra: null, manglik: null };
    if (exact && !(stars.rashi && stars.nakshatra && stars.manglik)) {
      throw new Error(`Could not work out the horoscope for ${c.code}. Use a listed birth place.`);
    }

    // Every value is written here, blank or real. Nothing is left to a column default.
    const data = {
      onboardedAt: seededAt,
      // Seeded profiles count as confirmed, so the "check these details" screen stays out of the way locally.
      detailsConfirmedAt: seededAt,
      profileCode: c.code,
      userId,
      managedByBureauId: c.managedByBureauId,
      managedByLabel: c.managedByLabel,
      fullName: c.fullName,
      gender: c.gender,
      dateOfBirth: c.dob,
      heightCm: c.heightCm,
      maritalStatus: c.maritalStatus,
      // Asked only of people who were married before.
      children: c.maritalStatus === "Never Married" ? null : "NONE",
      religion: c.religion,
      community: c.community,
      motherTongue: c.motherTongue,
      city: c.city,
      state: c.state,
      country: "India",
      education: c.education,
      college: c.college,
      profession: c.profession,
      company: c.company,
      annualIncomeLakhs: c.annualIncomeLakhs,
      familyType: c.familyType,
      familyValues: c.familyValues,
      fatherOccupation: c.fatherOccupation,
      motherOccupation: c.motherOccupation,
      siblingsCount: c.siblingsCount,
      birthTimeStatus: birth.status,
      birthTime: exact ? birth.time ?? null : null,
      birthTimeBand: birth.status === "ROUGH" ? birth.band ?? null : null,
      birthPlace: birth.status === "NOT_USED" ? null : birth.place ?? null,
      gotra: birth.gotra ?? null,
      rashi: stars.rashi,
      nakshatra: stars.nakshatra,
      manglik: stars.manglik,
      shareHoroscope: birth.share ?? false,
      diet: c.diet,
      drinking: c.drinking,
      smoking: c.smoking,
      about: c.about,
      hobbies: JSON.stringify(c.hobbies),
      avatarTone: c.avatarTone,
      visibleToBureaus: c.visibleToBureaus,
      blurPhotos: c.blurPhotos,
      hideContactInfo: c.hideContactInfo,
      contactPhone: c.phone,
      contactEmail: c.email || bureau1.contactEmail,
      verificationStatus: c.code === "SUT-1009" ? "PENDING" : "VERIFIED",
      profileStatus: "ACTIVE",
    };
    const profile = await prisma.candidateProfile.create({
      // Seeded profiles have no photos, so the photo item of the checklist is open.
      data: { ...data, completionScore: computeCompletionScore(data, 0) },
    });
    createdCandidates[c.code] = { id: profile.id, fullName: profile.fullName };
  }

  // 4. Partner Preferences for demo user (Aarav)
  await prisma.partnerPreference.create({
    data: {
      label: "Aarav's Preferences",
      candidateId: createdCandidates["SUT-1001"].id,
      gender: "Female",
      minAge: 25,
      maxAge: 31,
      minHeightCm: 155,
      maxHeightCm: 175,
      minIncomeLakhs: 15,
      religions: JSON.stringify(["Hindu", "Sikh", "Jain"]),
      communities: JSON.stringify([]),
      cities: JSON.stringify(["Delhi NCR", "Mumbai", "Bengaluru", "Chandigarh"]),
      maritalStatuses: JSON.stringify(["Never Married"]),
      educations: JSON.stringify([]),
      diets: JSON.stringify(["Vegetarian", "Eggetarian"]),
      mustHaveReligion: false,
      mustHaveLocation: false,
    },
  });

  // 5. Saved Preference Presets for Vivah Connect Bureau
  await prisma.partnerPreference.createMany({
    data: [
      {
        label: "Delhi NCR Veg Professionals (Female)",
        bureauId: bureau1.id,
        forClientName: "Groom Family — Sector 15 Noida",
        gender: "Female",
        minAge: 25,
        maxAge: 30,
        minHeightCm: 158,
        maxHeightCm: 174,
        minIncomeLakhs: 18,
        religions: JSON.stringify(["Hindu", "Sikh"]),
        communities: JSON.stringify(["Punjabi", "Agarwal", "Kayastha"]),
        cities: JSON.stringify(["Delhi NCR", "Chandigarh"]),
        maritalStatuses: JSON.stringify(["Never Married"]),
        educations: JSON.stringify([]),
        diets: JSON.stringify(["Vegetarian"]),
        mustHaveReligion: true,
        mustHaveLocation: false,
      },
      {
        label: "Doctors & Senior Engineers (Male)",
        bureauId: bureau1.id,
        forClientName: "Neha Bhatia (SUT-1011)",
        gender: "Male",
        minAge: 27,
        maxAge: 33,
        minHeightCm: 173,
        maxHeightCm: 192,
        minIncomeLakhs: 22,
        religions: JSON.stringify(["Hindu", "Sikh"]),
        communities: JSON.stringify([]),
        cities: JSON.stringify(["Delhi NCR", "Bengaluru", "Chandigarh", "Jaipur"]),
        maritalStatuses: JSON.stringify(["Never Married"]),
        educations: JSON.stringify(["B.Tech", "M.Tech", "MBA", "MBBS"]),
        diets: JSON.stringify(["Vegetarian"]),
        mustHaveReligion: true,
        mustHaveLocation: false,
      },
    ],
  });

  // 6. Interests & Mutual Match + Messages
  await prisma.interest.createMany({
    data: [
      {
        fromCandidateId: createdCandidates["SUT-1001"].id,
        toCandidateId: createdCandidates["SUT-1002"].id,
        status: "ACCEPTED",
        note: "Hi Ananya! Loved reading your profile—would be great to connect.",
      },
      {
        fromCandidateId: createdCandidates["SUT-1011"].id,
        toCandidateId: createdCandidates["SUT-1001"].id,
        initiatedByBureauId: bureau1.id,
        status: "PENDING",
        note: "Introduced by Vivah Connect Bureau on behalf of Neha Bhatia's family.",
      },
      {
        fromCandidateId: createdCandidates["SUT-1008"].id,
        toCandidateId: createdCandidates["SUT-1001"].id,
        status: "PENDING",
        note: "Our families are both in Delhi NCR—would love to speak further.",
      },
    ],
  });

  await prisma.message.createMany({
    data: [
      {
        fromCandidateId: createdCandidates["SUT-1001"].id,
        toCandidateId: createdCandidates["SUT-1002"].id,
        body: "Hi Ananya, thanks for accepting! How's your week in Gurugram going?",
        readAt: new Date(),
      },
      {
        fromCandidateId: createdCandidates["SUT-1002"].id,
        toCandidateId: createdCandidates["SUT-1001"].id,
        body: "Hey Aarav! Pretty busy wrapping a project, looking forward to the weekend. Heard you love trekking?",
        readAt: new Date(),
      },
      {
        fromCandidateId: createdCandidates["SUT-1001"].id,
        toCandidateId: createdCandidates["SUT-1002"].id,
        body: "Yes! Just got back from Triund last month. Happy to share pics and swap travel stories.",
      },
    ],
  });

  // 7. Shortlist & Bureau Notes
  await prisma.shortlist.create({
    data: {
      ownerCandidateId: createdCandidates["SUT-1001"].id,
      targetCandidateId: createdCandidates["SUT-1006"].id,
      folder: "Favorites",
    },
  });

  await prisma.bureauNote.createMany({
    data: [
      {
        bureauId: bureau1.id,
        candidateId: createdCandidates["SUT-1002"].id,
        pipelineStage: "FAMILY_INTERESTED",
        note: "Parents spoke over phone. Looking for a Delhi NCR family; open to meeting this weekend.",
      },
      {
        bureauId: bureau1.id,
        candidateId: createdCandidates["SUT-1008"].id,
        pipelineStage: "SHARED",
        note: "Shared biodata PDF with Malhotra family in Jaipur.",
      },
      {
        bureauId: bureau1.id,
        candidateId: createdCandidates["SUT-1001"].id,
        pipelineStage: "MEETING_FIXED",
        note: "Intro sent for Neha Bhatia (SUT-1011). Strong profile alignment.",
      },
    ],
  });

  // 8. Sample Moderation Report & Audit Logs
  await prisma.report.create({
    data: {
      reporterUserId: bureauUser1.id,
      reportedCandidateId: createdCandidates["SUT-1010"].id,
      reason: "Clarification requested on marital status documentation",
      details: "Routine bureau check before scheduling a family introduction.",
      status: "OPEN",
    },
  });

  await prisma.auditLog.createMany({
    data: [
      {
        actorUserId: admin.id,
        actorRole: "ADMIN",
        action: "BUREAU_APPROVED",
        entityType: "BureauProfile",
        entityId: bureau1.id,
        summary: "Approved Vivah Connect Bureau (DL-MB-2023-418) after document check.",
      },
      {
        actorUserId: bureauUser1.id,
        actorRole: "BUREAU",
        action: "INTRO_SENT",
        entityType: "Interest",
        entityId: createdCandidates["SUT-1001"].id,
        summary: "Vivah Connect Bureau sent an introduction from Neha Bhatia (SUT-1011) to Aarav Verma (SUT-1001).",
      },
      {
        actorUserId: bureauUser1.id,
        actorRole: "BUREAU",
        action: "BIODATA_EXPORTED",
        entityType: "CandidateProfile",
        entityId: createdCandidates["SUT-1008"].id,
        summary: "Vivah Connect Bureau exported masked biodata PDF for Ishita Agarwal (SUT-1008).",
      },
    ],
  });

  console.log("Seed complete! Demo accounts are for local development only.");
  console.log("Local demo password is set by DEMO_SEED_PASSWORD.");
  console.log("  End User: user@sutra.app");
  console.log("  Marriage Bureau: bureau@sutra.app");
  console.log("  Platform Admin: admin@sutra.app");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

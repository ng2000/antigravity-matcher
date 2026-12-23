/** Where a birth place is on the map, for horoscope calculations. */
export interface Place {
  latitude: number;
  longitude: number;
  timeZone: string;
}

const INDIA = "Asia/Kolkata";
const at = (latitude: number, longitude: number): Place => ({ latitude, longitude, timeZone: INDIA });

// The app's own city list, so the common cases never leave the server.
const KNOWN: Record<string, Place> = {
  "delhi ncr": at(28.61, 77.21),
  delhi: at(28.61, 77.21),
  "new delhi": at(28.61, 77.21),
  gurgaon: at(28.46, 77.03),
  gurugram: at(28.46, 77.03),
  noida: at(28.54, 77.39),
  mumbai: at(19.08, 72.88),
  bombay: at(19.08, 72.88),
  bengaluru: at(12.97, 77.59),
  bangalore: at(12.97, 77.59),
  hyderabad: at(17.39, 78.49),
  pune: at(18.52, 73.86),
  chandigarh: at(30.73, 76.78),
  jaipur: at(26.91, 75.79),
  ahmedabad: at(23.02, 72.57),
  kolkata: at(22.57, 88.36),
  calcutta: at(22.57, 88.36),
  chennai: at(13.08, 80.27),
  madras: at(13.08, 80.27),
  lucknow: at(26.85, 80.95),
  kochi: at(9.93, 76.27),
  cochin: at(9.93, 76.27),
  indore: at(22.72, 75.86),
  bhopal: at(23.26, 77.41),
  surat: at(21.17, 72.83),
  vadodara: at(22.31, 73.18),
  baroda: at(22.31, 73.18),
  nagpur: at(21.15, 79.09),
  nashik: at(20.0, 73.79),
  patna: at(25.59, 85.14),
  ranchi: at(23.34, 85.31),
  bhubaneswar: at(20.3, 85.82),
  guwahati: at(26.14, 91.74),
  dehradun: at(30.32, 78.03),
  amritsar: at(31.63, 74.87),
  ludhiana: at(30.9, 75.85),
  varanasi: at(25.32, 82.97),
  kanpur: at(26.45, 80.33),
  coimbatore: at(11.02, 76.96),
  madurai: at(9.93, 78.12),
  visakhapatnam: at(17.69, 83.22),
  vijayawada: at(16.51, 80.65),
  thiruvananthapuram: at(8.52, 76.94),
  trivandrum: at(8.52, 76.94),
  mysuru: at(12.3, 76.64),
  mysore: at(12.3, 76.64),
  mangaluru: at(12.91, 74.86),
  mangalore: at(12.91, 74.86),
  goa: at(15.49, 73.83),
  jammu: at(32.73, 74.86),
  raipur: at(21.25, 81.63),
};

/**
 * Finds a town's coordinates and time zone. Known cities are answered locally; anything else is
 * looked up with Open-Meteo's free geocoding service, which is sent the place name and nothing else.
 */
export async function locatePlace(name: string): Promise<Place | null> {
  const town = name.split(",")[0].trim().toLowerCase().replace(/\s+/g, " ");
  if (!town) return null;
  if (KNOWN[town]) return KNOWN[town];
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(town)}&count=5&language=en&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: { latitude: number; longitude: number; timezone?: string; country_code?: string }[] };
    const hit = data.results?.find((r) => r.country_code === "IN") ?? data.results?.[0];
    if (!hit || typeof hit.latitude !== "number" || typeof hit.longitude !== "number" || !hit.timezone) return null;
    return { latitude: hit.latitude, longitude: hit.longitude, timeZone: hit.timezone };
  } catch {
    return null;
  }
}

/** Minutes ahead of UTC that clocks in `timeZone` showed on that local date and time. */
export function utcOffsetMinutes(timeZone: string, date: string, time = "12:00"): number {
  const read = (instant: Date) => {
    const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(instant)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT";
    const m = part.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?/);
    return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : 0;
  };
  try {
    // Start from the wall-clock time read as UTC, then correct once with that moment's offset.
    const naive = new Date(`${date}T${time}:00Z`);
    const first = read(naive);
    return read(new Date(naive.getTime() - first * 60_000));
  } catch {
    return 330;
  }
}

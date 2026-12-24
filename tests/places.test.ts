import assert from "node:assert/strict";
import { test } from "node:test";
import { CITY_STATE, METRO_AREAS } from "../src/lib/constants";
import {
  canonicalCity, countryInText, findPlace, locatePlace, placeById, resolveBirthPlace, resolveCity, searchPlaces, searchWorld, stateOfCity,
  type Lookup, type LookupRow,
} from "../src/lib/places";

const first = (q: string) => searchPlaces(q)[0];
const row = (name: string, country_code: string, admin1: string, latitude: number, timezone: string): LookupRow =>
  ({ name, country_code, admin1, latitude, longitude: 10, timezone, country: country_code });
const standIn: Lookup = async (name) =>
  name === "Salem"
    ? [row("Salem", "IN", "Tamil Nadu", 11.65, "Asia/Kolkata"), row("Salem", "US", "Massachusetts", 42.5, "America/New_York"), row("Salem", "US", "Oregon", 44.9, "America/Los_Angeles")]
    : name === "Dhaka"
      ? [row("Dhaka", "IN", "Bihar", 26.7, "Asia/Kolkata"), row("Dhaka", "BD", "Dhaka", 23.8, "Asia/Dhaka")]
      : [];
const never: Lookup = async () => { throw new Error("the lookup was called"); };

test("search: the likeliest town first, old names included", () => {
  assert.equal(first("bom").name, "Mumbai");
  assert.equal(first("bom").matched, "Bombay");
  assert.equal(first("baroda").name, "Vadodara");
  assert.equal(first("gurg").name, "Gurugram");
  assert.equal(first("sangli").label, "Sangli, Maharashtra");
  assert.equal(first("sangli").matched, null);
  assert.ok(searchPlaces("navi mum").some((p) => p.name === "Navi Mumbai"));
  assert.ok(searchPlaces("greater no").some((p) => p.name === "Greater Noida"));
  assert.ok(searchPlaces("a").length <= 8);
  assert.deepEqual(searchPlaces("zzqxville"), []);
});

test("findPlace and canonicalCity", () => {
  assert.equal(findPlace("Visakhapatnam")?.name, "Visakhapatnam");
  assert.equal(findPlace("Baroda")?.name, "Vadodara");
  assert.equal(findPlace("Aurangabad, Bihar")?.state, "Bihar");
  assert.equal(findPlace("Aurangabad")?.state, "Maharashtra");
  assert.equal(findPlace("Sangli, Maharashtra")?.name, "Sangli");
  for (const own of ["Delhi NCR", "Goa"]) {
    const found = findPlace(own);
    assert.equal(found?.name, own);
    assert.ok(found && found.latitude > 0 && found.longitude > 0);
  }
  assert.deepEqual(canonicalCity("bangalore"), { city: "Bengaluru", state: "Karnataka" });
  assert.deepEqual(canonicalCity("Delhi NCR"), { city: "Delhi NCR", state: "Delhi" });
  assert.equal(Object.keys(CITY_STATE).length, 37);
  for (const [city, state] of Object.entries(CITY_STATE)) assert.deepEqual(canonicalCity(city), { city, state }, city);
  assert.equal(stateOfCity("Pune"), "Maharashtra");
  assert.equal(findPlace("Zzqxville"), null);
  for (const town of Object.values(METRO_AREAS).flat()) assert.equal(searchPlaces(town, 20).some((p) => p.name === town), true, town);
});

test("resolveCity", () => {
  assert.deepEqual(resolveCity({ city: "bangalore" }), { city: "Bengaluru", state: "Karnataka" });
  assert.deepEqual(resolveCity({ city: "Aurangabad", state: "Bihar" }), { city: "Aurangabad", state: "Bihar" });
  assert.deepEqual(resolveCity({ city: "Mumbai", state: "Kerala" }), { city: "Mumbai", state: "Kerala" });
  assert.deepEqual(resolveCity({ city: "rampur kalan", state: "Punjab" }), { city: "Rampur Kalan", state: "Punjab" });
  assert.deepEqual(resolveCity({ city: "salem", state: "Oregon", country: "United States" }), { city: "salem", state: "Oregon" });
  const mumbai = first("mumbai");
  assert.deepEqual(resolveCity({ cityId: mumbai.id, city: "x" }), { city: "Mumbai", state: "Maharashtra" });
  assert.equal(placeById(mumbai.id)?.name, "Mumbai");
});

test("a place outside India never becomes an Indian town", async () => {
  const salem = await locatePlace("Salem, Oregon, United States", "US", standIn);
  assert.deepEqual(salem, { latitude: 44.9, longitude: 10, timeZone: "America/Los_Angeles" });
  assert.equal((await locatePlace("Dhaka, Bangladesh", "BD", standIn))?.timeZone, "Asia/Dhaka");
  assert.equal(await locatePlace("Salem, United Kingdom", "GB", standIn), null);
  assert.equal(await locatePlace("Zzqxville Nowhere", null, standIn), null);
  assert.equal(await locatePlace("Zzqxville", "US", never), null);
  assert.equal(countryInText("Salem, Oregon, United States"), "US");
  assert.equal(countryInText("Sangli, Maharashtra"), null);
  const unsent = await resolveBirthPlace({ text: "Salem, Oregon, United States" }, { network: false });
  assert.deepEqual(unsent, { place: null, source: null, outsideIndia: true });
  const world = await searchWorld("Salem", standIn);
  assert.deepEqual(world.map((w) => w.countryCode), ["US", "US"]);
  assert.equal(world[1].label, "Salem, Oregon, US");
});

test("a listed town is resolved from the list, with no outside lookup", async () => {
  const listed = await resolveBirthPlace({ text: "Sangamner" }, { lookup: never });
  assert.equal(listed.source, "list");
  assert.equal(listed.place?.timeZone, "Asia/Kolkata");
  const stored = await resolveBirthPlace(
    { text: "Rampur Kalan, near Sangli", stored: { birthPlace: "Rampur Kalan, near Sangli", birthLat: 1, birthLng: 2, birthTz: "Asia/Kolkata" } },
    { lookup: never }
  );
  assert.equal(stored.source, "stored");
});

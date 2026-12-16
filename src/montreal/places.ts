import { z } from "zod";
import { venues } from "./catalog";

// Bind each restaurant branch once. Two locations often share a name.
export function placeIds() {
  if (!process.env.MONTREAL_PLACES_KEY) return {};
  try {
    const input = JSON.parse(process.env.MONTREAL_PLACE_IDS || "{}");
    const ids: Record<string, string> = {};
    for (const { id } of venues) {
      if (typeof input[id] === "string" && /^[a-zA-Z0-9_-]{5,180}$/.test(input[id]))
        ids[id] = input[id];
    }
    return ids;
  } catch {
    return {};
  }
}
const url = z.string().url().startsWith("https://");
const details = z.object({
  googleMapsUri: url,
  displayName: z.object({ text: z.string() }),
  rating: z.number().optional(),
  userRatingCount: z.number().optional(),
  currentOpeningHours: z
    .object({
      openNow: z.boolean().optional(),
      weekdayDescriptions: z.array(z.string()).optional(),
    })
    .optional(),
  statusText: z.string().optional(),
  attributions: z
    .array(z.object({ provider: z.string(), providerUri: url.optional() }))
    .default([]),
});
export type PlaceInfo = z.infer<typeof details>;
export async function livePlace(id: string, lang: string) {
  const result = await fetch(
    "https://places.googleapis.com/v1/places/" +
      encodeURIComponent(id) +
      "?languageCode=" +
      (lang === "fr" ? "fr" : "en"),
    {
      headers: {
        "X-Goog-Api-Key": process.env.MONTREAL_PLACES_KEY!,
        "X-Goog-FieldMask":
          "displayName,googleMapsUri,rating,userRatingCount,currentOpeningHours.openNow,currentOpeningHours.weekdayDescriptions,attributions",
      },
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    },
  );
  if (!result.ok) throw Error("Place unavailable");
  return details.parse(await result.json());
}

// Google Maps via the existing SerpApi adapter is an optional local fallback.
// Only look up our catalog addresses and never attach a same-name result to the wrong branch.
const serpPlace = z.object({
  title: z.string(),
  address: z.string(),
  rating: z.number().min(0).max(5).optional(),
  reviews: z.number().int().nonnegative().optional(),
  open_state: z.string().max(160).optional(),
  gps_coordinates: z.object({ longitude: z.number(), latitude: z.number() }),
});
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const sameBranch = (v: (typeof venues)[number], found: z.infer<typeof serpPlace>) => {
  const name = normalize(found.title);
  const address = normalize(found.address).split(" ");
  const street = normalize(v.address).split(" ");
  const [lng, lat] = v.point;
  const gps = found.gps_coordinates;
  const words = normalize(v.name)
    .split(" ")
    .filter((s) => s !== "mcgill" && s.length > 2);
  return (
    words.every((s) => name.split(" ").includes(s)) &&
    address.includes(street[0]) &&
    street.some(
      (w) =>
        w.length >= 4 &&
        !["boul", "rue", "place", "saint", "mont"].includes(w) &&
        address.includes(w),
    ) &&
    Math.hypot((lng - gps.longitude) * 78, (lat - gps.latitude) * 111) < 0.18
  );
};
export async function liveMapSearch(venueId: string, lang: string): Promise<PlaceInfo> {
  const v = venues.find((x) => x.id === venueId);
  if (!v || !process.env.SERPAPI_API_KEY) throw Error("Unavailable branch");
  const q = v.name + ", " + v.address + ", Montréal, QC, Canada";
  const params = new URLSearchParams({
    engine: "google_maps",
    type: "search",
    q,
    hl: lang === "fr" ? "fr" : "en",
    gl: "ca",
    no_cache: "true",
    api_key: process.env.SERPAPI_API_KEY,
  });
  const result = await fetch("https://serpapi.com/search.json?" + params, {
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
    redirect: "error",
    headers: { accept: "application/json" },
  });
  if (!result.ok) throw Error("Map lookup failed");
  const data = await result.json();
  const candidates: unknown[] = data?.place_results
    ? [data.place_results]
    : Array.isArray(data?.local_results)
      ? data.local_results
      : [];
  const place = candidates
    .map((p) => serpPlace.safeParse(p))
    .find((x) => x.success && sameBranch(v, x.data))?.data;
  if (!place || (place.rating === undefined && !place.open_state))
    throw Error("No reliable branch match");
  return details.parse({
    displayName: { text: place.title },
    googleMapsUri: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q),
    rating: place.rating,
    userRatingCount: place.reviews,
    statusText: place.open_state,
    attributions: [{ provider: "SerpApi", providerUri: "https://serpapi.com/maps-place-results" }],
  });
}

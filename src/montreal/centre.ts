import type { Point, Venue } from "./catalog";

// A local metre grid following the Guy–Concordia to Place-des-Arts axis.
// This is an editorial coverage target, not an administrative boundary.
export const centre = "Centre-ville · cœur";
export function localPoint([lng, lat]: Point) {
  const x = (lng + 73.58) * 78000,
    y = (lat - 45.495) * 111000;
  return { along: 0.525 * x + 0.851 * y, across: 0.851 * x - 0.525 * y };
}
export function cityPoint(along: number, across: number): Point {
  return [
    -73.58 + (0.525 * along + 0.851 * across) / 78000,
    45.495 + (0.851 * along - 0.525 * across) / 111000,
  ];
}
export function zone(point: Point) {
  const { along, across } = localPoint(point);
  if (along >= -325 && along <= 2000 && across >= -370 && across <= 345) return "core";
  if (along >= -490 && along <= 2390 && across >= -650 && across <= 1080) return "ring";
  return "outside";
}
export const coreCorners = [
  cityPoint(-325, -370),
  cityPoint(2000, -370),
  cityPoint(2000, 345),
  cityPoint(-325, 345),
];
export const stations: { name: string; point: Point; source: string }[] = [
  {
    name: "Guy-Concordia",
    point: [-73.58, 45.495],
    source: "https://en.wikipedia.org/wiki/Guy%E2%80%93Concordia_station",
  },
  {
    name: "Peel",
    point: [-73.57472, 45.50083],
    source: "https://en.wikipedia.org/wiki/Peel_station_(Montreal_Metro)",
  },
  {
    name: "McGill",
    point: [-73.57167, 45.50389],
    source: "https://en.wikipedia.org/wiki/McGill_station",
  },
  {
    name: "Place-des-Arts",
    point: [-73.56861, 45.50806],
    source: "https://en.wikipedia.org/wiki/Place-des-Arts_station",
  },
];
export function metres(a: Point, b: Point) {
  return Math.hypot((a[0] - b[0]) * 78000, (a[1] - b[1]) * 111000);
}
// Keep the area string portable across saved tables, invites and voice tools.
// A bare station retains the original 650 m search. Métro searches all four stops.
export type MetroFilter = { station?: string; radius: number };
export function metroArea({ station, radius }: MetroFilter) {
  const label = station || "Métro";
  return radius === (station ? 650 : 400) ? label : label + " · " + radius + " m";
}
export function metroFilter(area: string): MetroFilter | undefined {
  const [, label, distance] = area.match(/^(.+?)(?: · (\d{1,4}) m)?$/) ?? [];
  const station = stations.find((s) => s.name === label)?.name;
  if (!station && label !== "Métro") return;
  return { station, radius: distance ? Number(distance) : station ? 650 : 400 };
}
export function nearbyMetro(v: Venue, filter?: MetroFilter) {
  if ((!filter && zone(v.point) !== "core") || v.collected?.position === "approximate") return null;
  const nearest = stations
    .filter((s) => !filter?.station || s.name === filter.station)
    .map((s) => ({ ...s, metres: metres(v.point, s.point) }))
    .sort((a, b) => a.metres - b.metres)[0];
  if (!nearest || nearest.metres > (filter?.radius ?? 650)) return null;
  return { ...nearest, metres: Math.round(nearest.metres) };
}
export const streets = [
  ["Sainte-Catherine", /\b(?:sainte?|ste?|st) catherine\b/],
  ["Sherbrooke", /\bsherbrooke\b/],
  ["De Maisonneuve", /\b(?:de )?maisonneuve\b/],
  ["Crescent", /\bcrescent\b/],
  ["Mackay", /\bmackay\b/],
  ["Stanley", /\bstanley\b/],
  ["Drummond", /\bdrummond\b/],
  ["Bishop", /\bbishop\b/],
  ["Mayor", /\bmayor\b/],
  ["Phillips", /\bphillips\b/],
] as const;
export function streetName(input: string) {
  const s = input.toLowerCase().replace(/[.\s-]+/g, " ");
  return streets.find(([, pattern]) => pattern.test(s))?.[0];
}
export function centralArea(area: string) {
  return area === centre || streets.some(([name]) => name === area) || !!metroFilter(area);
}
export function areaMatch(area: string, v: Venue) {
  if (area === centre) return zone(v.point) === "core";
  if (streets.some(([name]) => name === area))
    return zone(v.point) !== "outside" && streetName(v.address) === area;
  const filter = metroFilter(area);
  if (filter) return !!nearbyMetro(v, filter);
  return undefined;
}

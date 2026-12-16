import type { Mode, Point } from "../src/montreal/catalog";
import type { Route } from "../src/montreal/planner";

const profiles = { walk: "foot", bike: "bike", drive: "car" };
let nextRequest = 0;
// The FOSSGIS demo is for single, deliberate lookups. Never batch the whole table.
export async function streetRoute(
  origin: Point,
  destination: Point,
  mode: Mode,
  signal: AbortSignal,
): Promise<Route> {
  if (mode === "metro" || Date.now() < nextRequest) throw Error("Route unavailable");
  nextRequest = Date.now() + 1100;
  const url =
    "https://routing.openstreetmap.de/routed-" +
    profiles[mode] +
    "/route/v1/driving/" +
    origin.join(",") +
    ";" +
    destination.join(",") +
    "?overview=full&geometries=geojson&steps=false";
  const response = await fetch(url, { signal, referrerPolicy: "origin", credentials: "omit" });
  if (!response.ok) throw Error("Route unavailable");
  const data = await response.json();
  const route = data?.routes?.[0];
  const path = route?.geometry?.coordinates;
  const close = (a: Point, b: Point) =>
    Math.abs(a[0] - b[0]) < 0.004 && Math.abs(a[1] - b[1]) < 0.003;
  if (
    data?.code !== "Ok" ||
    !Number.isFinite(route?.duration) ||
    route.duration < 0 ||
    route.duration > 43200 ||
    route.geometry?.type !== "LineString" ||
    !Array.isArray(path) ||
    path.length < 2 ||
    path.length > 9000 ||
    !path.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 2 &&
        p.every(Number.isFinite) &&
        p[0] > -74.3 &&
        p[0] < -73.2 &&
        p[1] > 45.1 &&
        p[1] < 45.95,
    ) ||
    !close(origin, path[0]) ||
    !close(destination, path[path.length - 1])
  )
    throw Error("No matching route");
  return {
    path,
    minutes: Math.max(1, Math.round(route.duration / 60)),
    estimated: false,
    source: "osrm",
  };
}

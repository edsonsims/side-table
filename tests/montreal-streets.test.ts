import { afterEach, describe, it, expect, vi } from "vitest";
import { origins, venues } from "../src/montreal/catalog";
import { knowledge } from "../src/montreal/knowledge";
import { serviceHours } from "../src/montreal/hours";
import { liveMapSearch } from "../src/montreal/places";
import { streetRoute } from "../montreal/streetRoute";
import { actionSchema } from "../src/montreal/session";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Montréal geographic data", () => {
  it("distinguishes restaurant records from address points and sources the hours separately", () => {
    const locations = new Map(knowledge().records.map(({ venue }) => [venue.id, venue]));
    expect(locations.size).toBe(venues.length);
    expect(locations.size).toBeGreaterThanOrEqual(78);
    expect([...locations.values()].filter((v) => v.hours)).toHaveLength(11);
    for (const v of locations.values()) {
      expect(v.coordinates?.source).toMatch(/^https:\/\/www.openstreetmap.org\/(?:node|way)\/\d+$/);
      expect(v.pointQuality).toMatch(/^(restaurant|address|building|approximate)$/);
      if (v.hours) expect(Object.keys(v.hours.weekly)).toHaveLength(7);
    }
    expect(locations.get("bishop")?.pointQuality).toBe("address");
    expect(locations.get("tsuku")?.pointQuality).toBe("restaurant");
    expect(actionSchema.parse({ view: "block" })).toEqual({ view: "block" });
    expect(actionSchema.safeParse({ view: "arbitrary" }).success).toBe(false);
  });
  it("uses Montréal time, split service, next-day requests and missing schedules", () => {
    const monday = new Date("2026-12-14T20:45:00Z");
    expect(serviceHours("tsuku", false, "", monday)?.within).toBe(false);
    expect(serviceHours("tsuku", false, "17:00", monday)?.within).toBe(true);
    expect(serviceHours("tsuku", false, "21:30", monday)?.within).toBe(false);
    expect(serviceHours("magpie", true, "19:00", monday)?.description).toContain("fermé");
    expect(serviceHours("magpie", true, "12:00", monday)).toMatchObject({
      within: true,
      description: expect.stringContaining("Demain"),
    });
    expect(serviceHours("west", false, "", new Date("2026-12-13T02:30:00Z"))?.within).toBe(true);
    expect(serviceHours("paul", false, "", monday)).toBeNull();
  });
  it("requests a single mode-specific street path and rejects stale, malformed and distant trips", async () => {
    vi.useFakeTimers();
    const start = origins["Mont-Royal"],
      end = venues[0].point;
    const signal = new AbortController().signal;
    const fetchRoute = vi.fn().mockImplementation(async () => ({
      ok: true,
      json: async () => ({
        code: "Ok",
        routes: [{ geometry: { type: "LineString", coordinates: [start, end] }, duration: 833 }],
      }),
    }));
    vi.stubGlobal("fetch", fetchRoute);
    await expect(streetRoute(start, end, "metro", signal)).rejects.toThrow();
    expect(fetchRoute).not.toHaveBeenCalled();
    for (const [mode, profile] of [
      ["bike", "bike"],
      ["walk", "foot"],
      ["drive", "car"],
    ] as const) {
      await expect(streetRoute(start, end, mode, signal)).resolves.toMatchObject({
        estimated: false,
        minutes: 14,
        path: [start, end],
        source: "osrm",
      });
      expect(fetchRoute).toHaveBeenLastCalledWith(
        expect.stringContaining("/routed-" + profile + "/"),
        expect.objectContaining({ signal, credentials: "omit" }),
      );
      await expect(streetRoute(start, end, mode, signal)).rejects.toThrow();
      vi.advanceTimersByTime(1250);
    }
    await expect(streetRoute(end, start, "walk", signal)).rejects.toThrow();
    vi.advanceTimersByTime(1250);
    fetchRoute.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        code: "Ok",
        routes: [
          { geometry: { type: "LineString", coordinates: [start, [NaN, 0], end] }, duration: 60 },
        ],
      }),
    });
    await expect(streetRoute(start, end, "walk", signal)).rejects.toThrow();
  });
  it("matches Google Maps results by branch, strips extraneous fields and avoids mismatches", async () => {
    vi.stubEnv("SERPAPI_API_KEY", "private-test");
    const matched = {
      title: "Tsukuyomi Ramen",
      address: "5207 St Laurent Blvd, Montréal",
      rating: 4.1,
      reviews: 59,
      open_state: "Open ⋅ Closes 9 PM",
      gps_coordinates: { latitude: 45.5241, longitude: -73.5948 },
      extraneous: "private-test",
    };
    const other = { ...matched, address: "1242 Bishop St, Montréal", rating: 2.2 };
    const lookup = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ local_results: [other, matched] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ place_results: other }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          place_results: { ...matched, gps_coordinates: { latitude: 45.49, longitude: -73.574 } },
        }),
      });
    vi.stubGlobal("fetch", lookup);
    await expect(liveMapSearch("unknown", "en")).rejects.toThrow();
    expect(lookup).not.toHaveBeenCalled();
    const r = await liveMapSearch("tsuku", "en");
    expect(r).toMatchObject({ rating: 4.1, userRatingCount: 59, statusText: "Open ⋅ Closes 9 PM" });
    expect(JSON.stringify(r)).not.toContain("private-test");
    expect(lookup.mock.calls[0][1].cache).toBe("no-store");
    await expect(liveMapSearch("tsuku", "en")).rejects.toThrow();
    await expect(liveMapSearch("tsuku", "fr")).rejects.toThrow();
  });
});

import { describe, it, expect } from "vitest";
import { districtCamera, home, minDetail, maxDetail } from "../montreal/districtCamera";
import { groupMatches, marketOf, pack, spotName, type Reserved } from "../montreal/clusters";
import { coreCorners, zone } from "../src/montreal/centre";
import { origins, venues } from "../src/montreal/catalog";
import { empty, rank } from "../src/montreal/planner";

const results = rank(empty());
const screens = [
  [366, 510],
  [320, 298],
  [940, 730],
  [1340, 450],
];
describe("Montréal camera", () => {
  it.each(screens)("frames the district or the whole catalog at %i × %i", (w, h) => {
    const initial = districtCamera(w, h);
    const collection = venues.map((v) => v.point);
    for (const points of [
      [...coreCorners, ...collection.filter((p) => zone(p) === "core")],
      collection,
    ]) {
      const camera = points === collection ? districtCamera(w, h, initial.fit(points)) : initial;
      for (const point of points) {
        const [x, y] = camera.pixel(point);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(w);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(h);
      }
    }
  });
  it("pans beyond downtown at all scales, including the opening scale", () => {
    const start = districtCamera(820, 590);
    for (const ratio of [0.001, 1, 300]) {
      const view = start.move(0, 0, ratio);
      expect(view.zoom).toBe(ratio === 1 ? 1 : ratio < 1 ? minDetail : maxDetail);
      const camera = districtCamera(820, 590, view);
      const p = camera.move(-10000, 10000);
      expect(Math.hypot(p.u - home.u, p.v - home.v)).toBeGreaterThan(3000);
      const back = districtCamera(820, 590, p).move(10000, -10000);
      expect(back.u).toBeCloseTo(home.u);
      expect(back.v).toBeCloseTo(home.v);
    }
    const point = origins["Mont-Royal"];
    const close = districtCamera(820, 590, start.focus(point));
    expect(close.pixel(point)).toEqual([820 * 0.49, 590 * 0.51]);
  });
  it("raises the skyline gradually and preserves the pinch target as pitch changes", () => {
    const cam = districtCamera(850, 625);
    const point = origins.Peel;
    const [x, y] = cam.pixel(point);
    const at = (zoom: number) => districtCamera(850, 625, cam.move(16, -10, zoom, x, y));
    expect(at(0.3).relief).toBe(0);
    expect(at(1.08).relief).toBe(0);
    expect(at(1.655).relief).toBeCloseTo(0.5);
    expect(at(2.6).relief).toBe(1);
    for (const zoom of [0.45, 1.4, 2, 3, 5]) {
      const [a, b] = at(zoom).pixel(point);
      expect(a).toBeCloseTo(x + 16);
      expect(b).toBeCloseTo(y - 10);
    }
  });
});
describe("restaurant clusters", () => {
  it.each(screens)(
    "keeps each branch reachable once without covering reserved boxes at %i × %i",
    (w, h) => {
      const camera = districtCamera(w, h, districtCamera(w, h).fit(venues.map((v) => v.point)));
      const featured = new Set(["bishop"]);
      const groups = groupMatches(results, featured, camera.pixel, w, h, camera.view.zoom);
      const taken: Reserved[] = [
        [0, 0, w, 48],
        [0, h - 60, w, h],
        [w / 2 - 67, 50, w / 2 + 67, 144],
      ];
      const obstacles = taken.slice();
      const spots = pack(groups, taken, w, h);
      expect(spots.length).toBeLessThan(results.length);
      expect(spots.flatMap((g) => g.items.map((m) => m.venue.id)).sort()).toEqual(
        venues
          .map((v) => v.id)
          .filter((id) => !featured.has(id))
          .sort(),
      );
      for (const spot of spots) {
        for (const d of [...(spot.plate ? [spot.plate] : []), ...spot.wings]) {
          for (const [l, t, r, b] of obstacles) {
            const dx = d.x - Math.max(l, Math.min(r, d.x));
            const dy = d.y - Math.max(t, Math.min(b, d.y));
            expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(d.r + 3);
          }
        }
      }
    },
  );
  it("keeps counters together, splits nearby branches and respects filtering", () => {
    const at = (zoom: number) => {
      const cam = districtCamera(980, 720, { ...home, zoom });
      return groupMatches(results, new Set(), cam.pixel, 980, 720, zoom);
    };
    const downtown = at(1);
    for (const [name, count] of [
      ["Time Out Market Montréal", 15],
      ["Le Cathcart", 10],
    ] as const) {
      expect(downtown.find((g) => marketOf(g) === name)?.items).toHaveLength(count);
    }
    const city = at(0.27);
    expect(city.length).toBeLessThan(downtown.length);
    const mixed = city.find((g) => g.items.length > 20)!;
    expect(marketOf(mixed)).toBeUndefined();
    expect(spotName(mixed)).toBe("Centre-ville");
    expect(city.every((g) => g.items.every((m) => m.venue.area === g.lead.venue.area))).toBe(true);
    const subset = results.filter((m) => m.venue.collected?.group === "Le Cathcart").slice(0, 2);
    expect(
      groupMatches(subset, new Set(), districtCamera(980, 720).pixel, 980, 720, 1)[0].items,
    ).toEqual(subset);
  });
});

it.each(screens)(
  "keeps food photos close to the pin and clear of other plates at %i × %i",
  (w, h) => {
    const camera = districtCamera(w, h);
    const selected = results.find((m) => m.venue.id === "bishop")!;
    const groups = groupMatches(results, new Set(), camera.pixel, w, h, 1, [selected]);
    const previews = groups.map(({ lead: m }) =>
      [m.dish, ...m.venue.menu.filter((d) => d !== m.dish && d.photo).slice(0, 2)].map((dish) => ({
        m,
        dish,
      })),
    );
    const spots = pack(
      groups,
      [
        [0, 0, w, 48],
        [0, h - 60, w, h],
      ],
      w,
      h,
      previews,
      selected,
    );
    const plates = spots.filter((g) => g.plate);
    expect(plates.length).toBeGreaterThan(w > 600 ? 3 : 0);
    for (const [i, g] of plates.entries()) {
      expect(Math.hypot(g.x - g.left, g.y - g.top)).toBeLessThanOrEqual(48.01);
      expect(Math.hypot(g.plate!.x - g.left, g.plate!.y - g.top)).toBeLessThanOrEqual(
        g.plate!.r + g.size / 2 + 0.01,
      );
      for (const other of plates.slice(0, i)) {
        for (const a of [g.plate!, ...g.wings])
          for (const b of [other.plate!, ...other.wings])
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r + 5.99);
      }
    }
  },
);

import { blockView, framing, streetPitch } from "../montreal/useStreets";
import { cityStyle } from "../montreal/streets";

describe("MapLibre street camera", () => {
  it.each(screens)(
    "starts overhead and reaches the block projection smoothly at %i × %i",
    (w, h) => {
      const camera = districtCamera(w, h);
      const { base, view } = framing(camera);
      expect(view(home).zoom).toBe(base);
      expect(streetPitch(base, base)).toBe(0);
      expect(streetPitch(base + 0.6, base)).toBeGreaterThan(0);
      expect(streetPitch(base + 0.6, base)).toBeLessThan(57);
      expect(blockView).toEqual({ zoom: 16.3, bearing: -32 });
      expect(streetPitch(blockView.zoom, base)).toBe(57);
      const fit = view(camera.fit(venues.map((v) => v.point)));
      expect(fit.zoom).toBeLessThan(base);
      expect(streetPitch(fit.zoom, base)).toBe(0);
    },
  );
  it("uses the same street features and building heights in both lighting modes", () => {
    const night = cityStyle(false),
      day = cityStyle(true);
    expect(day.sources).toEqual(night.sources);
    expect(day.light).not.toEqual(night.light);
    for (const style of [night, day]) {
      const towers = style.layers.find((l) => l.id === "towers");
      expect(towers).toMatchObject({ type: "fill-extrusion", "source-layer": "building" });
      expect(JSON.stringify(towers)).toContain("render_height");
      expect(style.layers.find((l) => l.id === "street")).toMatchObject({
        "source-layer": "transportation_name",
        type: "symbol",
      });
    }
  });
});

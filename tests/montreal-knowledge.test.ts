import { expect, it } from "vitest";
import { knowledge } from "../src/montreal/knowledge";

const { records, sources, coverage } = knowledge();

it("keeps a complete bilingual menu and a resolvable, acyclic trace for each branch item", () => {
  expect(new Set(records.map((r) => r.id)).size).toBe(records.length);
  expect(coverage.descriptions).toBe(records.length);
  for (const r of records) {
    expect(r.editorial.copy).toHaveLength(2);
    expect(r.editorial.copy.every((x) => x.trim().length > 0)).toBe(true);
    const seen = new Set<string>();
    for (const event of r.trace) {
      expect(event.locator).toBeTruthy();
      expect(event.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(seen.has(event.key)).toBe(false);
      if (event.derivedFrom) expect(seen.has(event.derivedFrom)).toBe(true);
      seen.add(event.key);
      for (const path of event.fields) expect(r).toHaveProperty(path);
    }
    for (const key of ["menu", "price", "description", "location", "classification", "coordinates"])
      expect(seen.has(key)).toBe(true);
    expect(r.trace.find((e) => e.key === "brand")?.method).toBe(
      r.venue.brand.asset ? "brand" : "lettering",
    );
    expect(seen.has("photo")).toBe(!!r.photo);
    expect(seen.has("instagram")).toBe(!!r.instagram);
    if (r.photo?.scope === "dish") {
      expect(r.photo.url).not.toBe(r.photo.source);
      if (r.collection && !r.photo.description) {
        expect(r.photo.caption).toBeTruthy();
        expect(seen.has("visual")).toBe(false);
        continue;
      }
      expect(r.photo.description?.every(Boolean)).toBe(true);
      expect(r.trace.find((e) => e.key === "visual")?.derivedFrom).toBe("photo");
    }
  }
});

it("maps every source back to exactly the records and fields it supports", () => {
  expect(new Set(sources.map((s) => s.url))).toEqual(
    new Set(records.flatMap((r) => r.trace.map((e) => e.source))),
  );
  expect(coverage.sources).toBe(sources.length);
  for (const s of sources) {
    const linked = records.filter((r) => r.trace.some((e) => e.source === s.url));
    expect(s.records).toEqual(linked.map((r) => r.id));
    const evidence = linked.flatMap((r) => r.trace.filter((e) => e.source === s.url));
    expect(s.fields).toEqual([...new Set(evidence.map((e) => e.key))]);
    expect(s.dates).toEqual([...new Set(evidence.map((e) => e.checked))]);
  }
});

it("keeps menu, social, photography and known gaps independent", () => {
  const get = (id: string) => records.find((r) => r.id === id)!;
  const p = get("poule/Poutine%20portugaise");
  expect(p.trace.find((e) => e.key === "price")?.source).toBe(p.dish.source);
  expect(p.photo?.source).toContain("cntraveler.com");
  expect(p.instagram?.source).toContain("instagram.com/reel/");
  const dish = get("rosa/Aloo%20Gobi");
  expect(dish.price.cents).toBeNull();
  expect(dish.trace.find((e) => e.key === "price")?.method).toBe("unknown");
  expect(dish.photo?.branchMatch).toBe("other");
  expect(dish.photo?.listing).toContain("Aloo Gobi");
  expect(get("drummond/Al%20Pastor").photo?.branchMatch).toBe("same");
  expect(get("union/Al%20Pastor").photo?.branchMatch).toBe("other");
  expect(get("union/Al%20Pastor").dish.review).toBe("historical");
  expect(get("gema/1889").trace.find((e) => e.key === "photo")?.method).toBe("caption");
  expect(get("gema/1889").photo?.published).toBe("2016-02-10");
  expect(get("gema/1889").price.source).toContain("pizzeriagema.com/");
  expect(get("gema/Vetri").photo?.scope).toBe("gallery");
  expect(get("gema/Vetri").trace.some((e) => e.key === "visual")).toBe(false);
  expect(get("tsuku/Salmon%20Zuke%20Don").photo?.servingVariant).toBe(true);
  expect(get("tsuku/Miso%20Ramen").photo).toBeNull();
});

it("exposes one place per listing with a complete menu and only place-level evidence", () => {
  const { places } = knowledge();
  expect(places).toHaveLength(coverage.branches);
  expect(new Set(places.map((p) => p.id)).size).toBe(coverage.branches);
  expect(places.flatMap((p) => p.menu.map((d) => d.id))).toEqual(records.map((r) => r.id));
  expect(places.filter((p) => p.venue.name === "Tsukuyomi").map((p) => p.id)).toEqual([
    "tsuku",
    "bishop",
  ]);
  expect(places.some((p) => p.feedback?.scope === "hall")).toBe(true);
  for (const place of places) {
    expect(place.id).toBe(place.venue.id);
    expect(place.menu.length).toBeGreaterThan(0);
    expect(place.feedback?.scope).not.toBe("dish");
    const keys = new Set<string>();
    for (const e of place.trace) {
      expect(["photo", "menu", "classification", "price", "description"]).not.toContain(e.key);
      if (e.derivedFrom) expect(keys.has(e.derivedFrom)).toBe(true);
      keys.add(e.key);
      for (const field of e.fields) expect(place).toHaveProperty(field);
    }
    expect(keys.has("location")).toBe(true);
    for (const item of place.menu) {
      const record = records.find((r) => r.id === item.id)!;
      expect(record.venue.id).toBe(place.id);
      expect(item.price).toEqual(record.price);
    }
  }
});

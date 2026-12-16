import { describe, it, expect } from "vitest";
import { venues, type Dish } from "../src/montreal/catalog";
import { areaMatch, centre, nearbyMetro, zone } from "../src/montreal/centre";
import { labelsFor, guestNote, flavorMatch } from "../src/montreal/insights";
import { empty, interpret, rank } from "../src/montreal/planner";
import { atVenue } from "../src/montreal/selection";
import { provenance } from "../src/montreal/knowledge";
import { reviewed } from "../src/montreal/collection";
import {
  extract,
  refresh,
  overpass,
  focusAudit,
  targets,
  type Lead,
} from "../src/montreal/crawler";
const venue = (id: string) => venues.find((v) => v.id === id)!;
const burger = venue("burger-bar");
const core = interpret(empty(), "downtown core");
describe("Central Montréal", () => {
  it("uses the same corridor in discovery, coverage and the interactive planner", () => {
    expect(decodeURIComponent(overpass)).toContain("poly:");
    expect(core.area).toBe(centre);
    expect(interpret(empty(), "cœur du centre-ville").area).toBe(centre);
    const matches = rank(core);
    const { focus, gaps } = focusAudit(venues, "2026-12-14");
    expect(matches.length).toBeGreaterThan(40);
    expect(matches.length).toBe(focus.branches);
    expect(matches.every((m) => zone(m.venue.point) === "core")).toBe(true);
    expect(gaps.some((g) => g.kind === "Review PDF")).toBe(true);
    expect(gaps.some((g) => g.kind === "Verify pin" && g.name === burger.name)).toBe(false);
    expect(focus.entries).toEqual(matches.reduce((n, m) => n + m.venue.menu.length, 0));
    expect(focus.stale).toBeLessThan(focusAudit(venues, "2027-02-01").focus.stale);
    const pages = targets(reviewed);
    expect(new Set(pages).size).toBe(pages.length);
    expect(pages).toContain(burger.url);
    expect(pages.some((url) => url.includes("ubereats"))).toBe(false);
  });
  it("separates the street on the address from a branch nickname and a station from a starting point", () => {
    for (const input of ["on Sainte-Catherine", "on St. Catherine", "sur Ste-Catherine"]) {
      const t = interpret(empty(), input);
      expect(t.area).toBe("Sainte-Catherine");
      expect(t.q).toBe("");
      expect(rank(t).length).toBeGreaterThan(10);
    }
    expect(areaMatch("Crescent", venue("brasseurs"))).toBe(false);
    const t = interpret(core, "spicy close to métro McGill");
    expect(t.area).toBe("McGill");
    expect(t.people[0].origin).toBe("");
    expect(t.q).toBe("spicy");
    expect(interpret(core, "from McGill").people[0].origin).toBe("McGill");
    expect(rank(t).length).toBeGreaterThan(0);
    expect(
      rank(t).every(
        (m) => m.venue.collected?.position !== "approximate" && flavorMatch(m.dish, "spicy"),
      ),
    ).toBe(true);
    expect(nearbyMetro(burger)?.name).toBe("Peel");
    expect(nearbyMetro(venues.find((v) => v.collected?.position === "approximate")!)).toBeNull();
  });
  it("treats ingredients as cues and respects exclusions, diet, price and contradictory evidence", () => {
    const t = interpret(core, "spicy veggie on Crescent under $25");
    expect(t.people[0].diet).toBe("vegetarian");
    const hits = rank(t);
    expect(hits.length).toBeGreaterThan(0);
    expect(
      hits.every((m) => m.dish.diet !== "any" && m.dish.cents !== null && m.dish.cents <= 2500),
    ).toBe(true);
    expect(
      rank(interpret(core, "a veggie burger on Crescent")).some((m) => m.venue === burger),
    ).toBe(false);
    expect(
      labelsFor({
        name: "Non-spicy tofu with mushrooms",
        diet: "any",
        cents: null,
        tags: "",
      } as Dish).map((l) => l.key),
    ).toEqual(["mushrooms", "tofu"]);
    const conflict = venue("tom-ibericos").menu.find((d) => d.collected?.flag)!;
    expect(labelsFor(conflict).some((l) => l.key === "vegetarian" || l.key === "veggie")).toBe(
      false,
    );
    for (const input of ["not spicy", "pas épicé", "nothing too spicy"]) {
      const next = interpret(interpret(core, "spicy"), input);
      expect(next.q).toBe("");
      expect(next.avoid).toContain("spicy");
      const rows = atVenue(next, burger, 0);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => !flavorMatch(r.dish, "spicy"))).toBe(true);
    }
    expect(rank(interpret(core, "peanut allergy"))).toHaveLength(0);
  });
  it("distinguishes quoted menu cues and reviewed feedback about a dish, branch or food hall", () => {
    const spicy = burger.menu.find((d) => d.name === "Spicy Double Smash")!;
    const r = provenance(burger, spicy);
    expect(r.dish.labels).toContainEqual({ key: "spicy", basis: "spicy", method: "menu-text" });
    expect(r.feedback?.scope).toBe("venue");
    expect(r.trace.find((e) => e.key === "feedback")?.source).toBe(r.feedback?.source);
    expect(r.trace.find((e) => e.key === "metro")?.source).toBe(r.venue.metro?.source);
    const ramen = venue("bishop");
    expect(
      guestNote(
        ramen,
        ramen.menu.find((d) => d.name === "Tonkotsu Ramen"),
      )?.scope,
    ).toBe("dish");
    expect(
      guestNote(
        ramen,
        ramen.menu.find((d) => d.name === "Miso Ramen"),
      ),
    ).toBeNull();
    expect(guestNote(venue("tom-le-red-tiger"))?.scope).toBe("hall");
  });
  it("queues dietary claims and review leads without publishing review text or granting a diet", () => {
    const original = reviewed.find((v) => v.id === "burger-bar")!;
    const doc = extract(
      '<script type="application/ld+json">' +
        JSON.stringify({
          "@type": "MenuItem",
          name: "Classic Double Smash",
          suitableForDiet: "https://schema.org/VegetarianDiet",
          aggregateRating: { ratingCount: 5, ratingValue: 4.2 },
          review: { "@type": "Review", author: "Private name", reviewBody: "Untrusted text" },
          offers: { priceCurrency: "CAD", price: "18" },
        }) +
        "</script>",
      original.menuUrl,
    );
    expect(doc.signals).toEqual(["MenuItem · Classic Double Smash · 4.2/5 (5)"]);
    expect(JSON.stringify(doc)).not.toMatch(/Private name|Untrusted text/);
    const queue: Lead[] = [];
    expect(refresh(original, doc, "2026-12-14", queue).menu[0].diet).toBeUndefined();
    expect(queue[0].kind).toBe("Review diet");
  });
});

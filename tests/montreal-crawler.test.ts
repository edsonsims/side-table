import { describe, it, expect, afterEach } from "vitest";
import {
  extract,
  refresh,
  prospects,
  merge,
  permitted,
  policy,
  endpoint,
  overpass,
  type Lead,
} from "../src/montreal/crawler";
import { reviewed, listing, updateSchema } from "../src/montreal/collection";
import { applyUpdate, venues } from "../src/montreal/catalog";
import { knowledge } from "../src/montreal/knowledge";
import { empty, rank, interpret } from "../src/montreal/planner";
const burger = reviewed.find((v) => v.id === "burger-bar")!;
const cafe = reviewed.find((v) => v.id === "cafe-parvis")!;
const hall = reviewed.find((v) => v.id === "tom-marusan")!;
const conflict = reviewed.find((v) => v.id === "tom-ibericos")!;
const date = "2026-12-14";
const snapshot = (data: unknown) => ({
  version: 1,
  revision: "abcdef123456abcd",
  publishedAt: date + "T00:00:00Z",
  listings: data,
});
afterEach(() => applyUpdate());
describe("Downtown collection", () => {
  it("restricts URLs and applies a specific robot group and longest matching path", () => {
    expect(permitted(burger.menuUrl)).toBe(true);
    expect(permitted(overpass)).toBe(true);
    for (const bad of [
      "http://127.0.0.1",
      "https://www.timeout.com@invalid.test/menu",
      "https://www.timeout.com/elsewhere",
      "https://www.lecathcart.com/en/?redirect=any",
      overpass + "a",
      reviewed.find((v) => v.channel === "delivery")!.menuUrl,
    ])
      expect(permitted(bad)).toBe(false);
    const rules =
      "User-agent: *\nDisallow: /\nUser-agent: SideTableBot\nDisallow: /en/*\nAllow: /en/restaurant/\nCrawl-delay: 4";
    expect(policy(rules, "/en/private").allowed).toBe(false);
    expect(policy(rules, "/en/restaurant/new/")).toEqual({ allowed: true, delay: 4000 });
    expect(policy("User-agent: *\nDisallow: /menu$", "/menu").allowed).toBe(false);
  });
  it("keeps links on approved hosts and flags changed PDFs independently of dish matches", () => {
    const html =
      '<a href="/time-out-market-montreal/restaurants/test">Test</a><a href="https://example.org/test.pdf">off-site</a><a href="https://assets.timeout.com/application/pdf/new.pdf">New</a><img alt="Front door" src="https://media.timeout.com/example.jpg">';
    const parsed = extract(html, hall.locationUrl),
      pending: Lead[] = [];
    expect(parsed.pages).toEqual([
      "https://www.timeout.com/time-out-market-montreal/restaurants/test",
    ]);
    expect(parsed.pdfs).toHaveLength(1);
    expect(refresh(hall, parsed, date, pending)).toEqual(hall);
    expect(pending[0]).toMatchObject({ kind: "Menu link", url: parsed.pdfs[0] });
  });
  it("refreshes only price evidence on a heading match and queues outliers and ambiguous items", () => {
    const page = extract(
      "<h4>Classic <em>Poutine</em> 11.50</h4><h4>Classic Double Smash 180</h4><h4>Soup 9</h4><h4>Vegetarian Nachos 19</h4><h4>Vegetarian Nachos 22</h4>",
      burger.menuUrl,
    );
    const flags: Lead[] = [];
    const updated = refresh(burger, page, date, flags);
    expect(updated.menu[1]).toMatchObject({ cents: 1150, priceChecked: date, priceMethod: "html" });
    expect(updated.menu[0]).toEqual(burger.menu[0]);
    expect(flags.map((r) => r.kind)).toEqual(["Check price", "New dish", "Check price"]);
    applyUpdate(snapshot([updated]));
    const rec = knowledge().records.find((r) => r.id === "burger-bar/Classic%20Poutine")!;
    expect(rec.price.checked).toBe(date);
    expect(rec.photo?.checked).toBe(burger.checked);
    expect(rec.trace.find((e) => e.key === "price")?.checked).toBe(date);
    expect(rec.dish.checked).toBe(burger.checked);
    const source = endpoint(cafe);
    const next = refresh(cafe, extract("<p>Red Margherita &mdash; 19</p>", source), date, []);
    expect(next.menu[0]).toMatchObject({ cents: 1900, priceSource: cafe.menuUrl });
  });
  it("parses structured menu items, ignores other currencies and reindexes the planner", () => {
    const html =
      '<script type="application/ld+json">{broken}</script><script type="application/ld+json">' +
      JSON.stringify({
        "@graph": [
          {
            "@type": "MenuItem",
            name: "Testgnocchi",
            image: "/special.jpg",
            offers: { price: "11.10", priceCurrency: "CAD" },
          },
          { "@type": "MenuItem", name: "Other", offers: { price: 7, priceCurrency: "USD" } },
          { "@type": "Restaurant", name: "Brand", image: "/hero.jpg" },
        ],
      }) +
      "</script>";
    const flags: Lead[] = [];
    const v = refresh(burger, extract(html, burger.menuUrl), date, flags);
    expect(v.menu).toHaveLength(burger.menu.length + 1);
    expect(v.menu.at(-1)).toMatchObject({
      cents: 1110,
      method: "jsonld",
      photo: { url: "https://burgerbarcrescent.com/special.jpg" },
    });
    expect(flags[0].detail).toBe("Other");
    applyUpdate(snapshot([v]));
    expect(rank(interpret(empty(), "Testgnocchi downtown"))[0].dish.name).toBe("Testgnocchi");
    expect(() => applyUpdate(snapshot([{ ...v, id: "tsuku" }]))).toThrow();
    expect(venues.find((b) => b.id === v.id)?.menu.at(-1)?.name).toBe("Testgnocchi");
  });
  it("prevents incomplete, stale, duplicate or untrusted imports", () => {
    expect(merge(reviewed, [burger])).toEqual(reviewed);
    for (const data of [
      [{ ...burger, checked: "2026-10-01" }],
      [{ ...burger, menu: burger.menu.slice(0, 1) }],
      [{ ...burger, id: "another" }],
      [burger, burger],
      [{ ...burger, menuUrl: "javascript:alert(1)" }],
      [{ ...burger, point: [45, -73] }],
    ])
      expect(() => merge(reviewed, data)).toThrow();
    expect(
      updateSchema.safeParse(snapshot([{ ...burger, secret: "unknown property" }])).success,
    ).toBe(false);
  });
  it("requires geographic and menu review before an OSM candidate can enter the planner", () => {
    const node = {
      id: 9,
      type: "node",
      lat: 45.5,
      lon: -73.57,
      tags: { name: "Downtown fixture", cuisine: "example" },
    };
    const count = venues.length;
    const found = prospects(
      {
        elements: [
          node,
          { ...node, id: 10, lat: 0 },
          { ...node, id: 12, tags: { name: burger.name } },
        ],
      },
      reviewed,
    );
    expect(found).toEqual([
      expect.objectContaining({
        kind: "OSM candidate",
        url: "https://www.openstreetmap.org/node/9",
      }),
    ]);
    expect(venues).toHaveLength(count);
  });
  it("does not certify a dietary claim contradicted by the menu", () => {
    const dish = conflict.menu.find((d) => d.flag)!;
    expect(
      listing.safeParse({ ...conflict, menu: [{ ...dish, diet: "vegetarian" }] }).success,
    ).toBe(false);
    expect(
      rank(interpret(empty(), "vegetarian paella downtown")).some((m) => m.dish.name === dish.name),
    ).toBe(false);
    expect(rank(interpret(empty(), "Downtown")).every((m) => m.venue.area === "Centre-Ville")).toBe(
      true,
    );
  });
});

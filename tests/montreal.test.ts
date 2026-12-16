import { describe, it, expect, vi, afterEach } from "vitest";
import {
  answer,
  empty,
  example,
  interpret,
  rank,
  guest,
  routeKey,
  searchMenu,
  nextQuestion,
} from "../src/montreal/planner";
import { atVenue, menuRequest } from "../src/montreal/selection";
import { placer } from "../montreal/markers";
import { snapshotSchema, fresh } from "../src/montreal/session";
import { venues, photos, origins } from "../src/montreal/catalog";
import { decodeShape, readPosts, Tables, tripBatch } from "../src/montreal/api";
afterEach(() => vi.unstubAllGlobals());
describe("Montréal dinner planning", () => {
  it.each([
    "Je voudrais une pizza végétarienne au centre-ville de Montréal. Mon budget est de 25$.",
    "I want vegetarian pizza in downtown Montreal. My budget is $25. Show me a place.",
  ])("applies a separate spoken budget without adding dish keywords: %s", (text) => {
    const table = interpret(empty(), text);
    expect(table.q).toBe("pizza");
    expect(table.people[0].diet).toBe("vegetarian");
    expect(table.budget).toBe(2500);
    expect(rank(table).some((m) => m.venue.id === "il")).toBe(true);
  });
  it("sorts eligible plates in both languages without changing the table or venue", () => {
    const venue = venues.find((v) => v.id === "tsuku")!;
    const table = example();
    const original = structuredClone(table);
    const before = venue.menu.map((d) => d.name);
    for (const text of [
      "Cheapest first",
      "something cheaper",
      "Sort the menu by price",
      "Les moins chères d’abord",
      "prix croissant",
    ]) {
      const req = menuRequest(table, 0, text, "recommended");
      expect(req).toEqual({ table: original, order: "price" });
      const rows = atVenue(req.table, venue, 0, {}, req.order);
      expect(rows[0].dish.name).toBe("Vegan Goma Mazemen");
      expect(rows.every((row) => row.match.order[1].name === "Tonkotsu Ramen")).toBe(true);
    }
    expect(venue.menu.map((d) => d.name)).toEqual(before);
    expect(table).toEqual(original);
  });
  it("keeps safety and photo restrictions when sorting, and never assigns missing prices", () => {
    const t = menuRequest(
      empty(),
      0,
      "Vegan under $19, photos only, cheapest first",
      "recommended",
    );
    expect(t.table).toMatchObject({ budget: 1900, photosOnly: true });
    expect(t.table.people[0].diet).toBe("vegan");
    const paused = menuRequest(t.table, 0, "I have a peanut allergy, cheapest first", "price");
    expect(paused.table.warning).toBeTruthy();
    const venue = venues.find((v) => v.menu.every((d) => d.cents === null))!;
    expect(atVenue(paused.table, venue, 0, {}, "price")).toHaveLength(0);
    const rows = atVenue(empty(), venue, 0, {}, "price");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.dish.cents === null)).toBe(true);
  });
  it("keeps skipped questions skipped across shared snapshots and accepts later corrections", () => {
    let t = interpret(empty(), "ramen for two");
    for (const [step, value] of [
      ["origins", "Skip"],
      ["time", "flexible"],
      ["budget", "no limit"],
    ]) {
      expect(nextQuestion(t)).toBe(step);
      t = interpret(t, value);
    }
    const saved = snapshotSchema.parse(fresh(t)).table;
    expect(nextQuestion(saved)).toBeNull();
    expect(saved.q).toBe("ramen");
    expect(rank(saved)[0].trips).toEqual([null, null]);
    const changed = interpret(saved, "at 7:30 PM under $25 per person");
    expect(changed).toMatchObject({ time: "19:30", budget: 2500, q: "ramen" });
    expect(nextQuestion(changed)).toBeNull();
  });
  it("keeps a skipped time separate from a small budget and respects a dietary warning", () => {
    let t = interpret(empty(), "pizza");
    for (const turn of ["skip", "skip", "20"]) t = interpret(t, turn);
    expect(t).toMatchObject({ time: "", budget: 2000 });
    t = interpret(t, "peanut allergy");
    expect(nextQuestion(t)).toBeNull();
    expect(rank(interpret(t, "skip"))).toEqual([]);
  });
  it("has unique, attributable, mappable menu records", () => {
    expect(new Set(venues.map((v) => v.id)).size).toBe(venues.length);
    for (const v of venues) {
      expect(v.url).toMatch(/^https:/);
      expect(origins[v.area]).toBeDefined();
      expect(new Set(v.menu.map((d) => d.name)).size).toBe(v.menu.length);
      for (const d of v.menu) {
        expect(d.cents === null || (Number.isInteger(d.cents) && d.cents > 0)).toBe(true);
        if (d.photo) expect(photos[d.photo].source).toMatch(/^https:/);
      }
    }
  });
  it("fits different diets, dishes and origins in the same order", () => {
    const [m] = rank(example());
    expect(m.venue.id).toBe("tsuku");
    expect(m.order.map((d) => d.name)).toEqual([
      "Goma Vegan Ramen",
      "Tonkotsu Ramen",
      "Goma Vegan Ramen",
    ]);
    expect(m.total).toBe(5550);
    expect(m.trips.every((r) => r?.estimated)).toBe(true);
    expect(answer(example(), m, false)).toContain("Longest trip");
  });
  it("separates serving requests and respects a spoken total", () => {
    const t = interpret(
      empty(),
      "Dinner for two, one vegetarian and one tonkotsu, $38 total at 7:30 pm",
    );
    expect(t).toMatchObject({ time: "19:30", budget: 3800, total: true });
    expect(t.people.map((p) => [p.diet, p.wish])).toEqual([
      ["vegetarian", ""],
      ["any", "tonkotsu"],
    ]);
    expect(rank(t)[0].total).toBe(3700);
  });
  it("keeps notes across turns and edits a single guest", () => {
    const t = interpret(
      empty(),
      "Dinner for three. I'm Ana from Mont-Royal, Lucas is coming from downtown and Sophie bikes from Rosemont",
    );
    expect(t.people.map((p) => [p.name, p.origin])).toEqual([
      ["Ana", "Mont-Royal"],
      ["Lucas", "Centre-Ville"],
      ["Sophie", "Rosemont"],
    ]);
    const updated = interpret(t, "Lucas wants tonkotsu");
    expect(updated.people[1].wish).toBe("tonkotsu");
    expect(t.people[1].wish).toBe("");
    expect(updated.people[2].mode).toBe("bike");
    expect(interpret(updated, "everyone wants pizza").people.every((p) => !p.wish)).toBe(true);
  });
  it("finds French dishes and parses French notes", () => {
    const t = interpret(
      empty(),
      "Pizza pour deux, 25 $ par personne à 19h30, je suis végétarienne",
    );
    expect(t).toMatchObject({ q: "pizza", time: "19:30", budget: 2500 });
    expect(t.people).toHaveLength(2);
    expect(t.people[0].diet).toBe("vegetarian");
    expect(rank(t)[0].order[0].diet).toBe("vegetarian");
    expect(rank(interpret(empty(), "risotto aux champignons"))[0].venue.id).toBe("lov");
  });
  it("understands a companion and handles short replies to each follow-up", () => {
    let t = interpret(empty(), "I'm vegetarian and my friend wants tonkotsu");
    expect(t.people.map((p) => [p.diet, p.wish])).toEqual([
      ["vegetarian", ""],
      ["any", "tonkotsu"],
    ]);
    for (const turn of ["Mile End", "McGill", "7", "25"]) t = interpret(t, turn);
    expect(t.people.map((p) => p.origin)).toEqual(["Mile End", "McGill"]);
    expect(t).toMatchObject({ time: "19:00", budget: 2500 });
    expect(rank(t)).toHaveLength(2);
  });
  it("returns distinct, selectable plates that suit the active guest", () => {
    const t = interpret(empty(), "ramen");
    const matches = searchMenu(t, 0).filter((m) => m.match.venue.id === "tsuku");
    expect(matches.map((r) => r.dish.name)).toEqual(
      expect.arrayContaining(["Tonkotsu Ramen", "Miso Ramen", "Goma Vegan Ramen"]),
    );
    expect(
      searchMenu(example(), 0).every(
        (r) => r.dish.diet !== "any" && r.match.order[1].name === "Tonkotsu Ramen",
      ),
    ).toBe(true);
  });
  it.each([
    [372, 305],
    [860, 542],
  ])("separates guests starting together on a %d by %d map", (w, h) => {
    const mobile = w < 500;
    const place = placer(w, h, mobile);
    const pins = Array.from({ length: 6 }, (_, i) =>
      place(w / 2, h / 2, mobile ? 20 : 25, "Guest " + i + " · 17 min"),
    );
    for (const [i, p] of pins.entries()) {
      expect(p.x).toBeGreaterThan(15);
      expect(p.y).toBeLessThan(h - 15);
      for (const other of pins.slice(0, i))
        expect(Math.hypot(other.x - p.x, other.y - p.y)).toBeGreaterThan(39);
    }
  });
  it("treats destination, guest counts and evening times as separate notes", () => {
    const group = interpret(empty(), "We're three, two vegetarians and one wants chicken at 7");
    expect(group.people.map((p) => [p.diet, p.wish])).toEqual([
      ["vegetarian", ""],
      ["vegetarian", ""],
      ["any", "chicken"],
    ]);
    expect(group.time).toBe("19:00");
    expect(rank(group).length).toBeGreaterThan(0);
    const fr = interpret(empty(), "Je veux des pâtes pour deux à 19 h, 30 $ chacun");
    expect(fr).toMatchObject({ time: "19:00", budget: 3000, q: "pasta" });
    const oldPort = interpret(
      empty(),
      "I want a romantic place in Old Montreal with a vegetarian option under $40",
    );
    expect(rank(oldPort)[0].venue.id).toBe("lov");
  });
  it("keeps unsupported demands and unknown prices out of budget matches", () => {
    expect(rank(interpret(empty(), "sushi downtown")).length).toBeGreaterThanOrEqual(3);
    expect(rank(interpret(empty(), "sushi under $1 downtown"))).toHaveLength(0);
    expect(rank(interpret(empty(), "signature butter chicken"))[0].total).toBeNull();
    expect(rank(interpret(empty(), "signature butter chicken under $80"))).toHaveLength(0);
    const pizza = interpret(empty(), "pizza for two $35 total");
    expect(pizza.people).toHaveLength(2);
    expect(pizza.budget).toBe(3500);
    expect(rank(pizza)[0]).toMatchObject({ venue: { id: "brigade" }, total: 3190 });
  });
  it("uses the whole budget for mixed-price orders", () => {
    const t = {
      ...empty(),
      budget: 4300,
      total: true,
      people: [guest(0), { ...guest(1), wish: "diavola" }],
    };
    const m = rank(t).find((m) => m.venue.id === "gema");
    expect(m).toBeUndefined();
    const ok = rank({ ...t, budget: 4500 }).find((m) => m.venue.id === "gema");
    expect(ok?.total).toBe(4500);
  });
  it("pauses for unverified restrictions and never drops them on a food edit", () => {
    const t = interpret(example(), "I have a peanut allergy");
    expect(rank(interpret(t, "everyone wants tacos"))).toEqual([]);
    expect(answer(t, undefined, false)).toContain("paused");
    expect(interpret(t, "start over")).toEqual(empty());
  });
  it("recognizes exclusions and supports a direct dish selection", () => {
    expect(rank(interpret(empty(), "pepperoni pizza, no pork"))).toHaveLength(0);
    expect(
      rank({ ...empty(), people: [{ ...guest(0), wish: "Risotto • parmesan végétal" }] })[0].dish
        .name,
    ).toBe("Risotto • parmesan végétal");
  });
  it("handles location filters separately from departure points", () => {
    const t = interpret(empty(), "pizza in Mile End");
    expect(t.area).toBe("Mile End");
    expect(rank(t).every((m) => m.venue.area === "Mile End")).toBe(true);
    expect(interpret(t, "I am walking from McGill").people[0]).toMatchObject({
      mode: "walk",
      origin: "McGill",
    });
  });
});
describe("Live table and routing", () => {
  it("enforces valid modes, origins, clock values and party size", () => {
    const t = example();
    for (const change of [
      { people: [{ ...guest(0), origin: "anywhere" }] },
      { time: "24:00" },
      { people: Array(7).fill(guest(0)) },
      { people: [{ ...guest(0), mode: "plane" }] },
    ]) {
      expect(snapshotSchema.safeParse(fresh({ ...t, ...change } as typeof t)).success).toBe(false);
    }
  });
  it("rejects stale writes and expires shared state and clients", () => {
    let now = 0;
    const tables = new Tables(() => now);
    const id = tables.create(fresh(empty()))!;
    const r = tables.get(id)!;
    const client = { write: vi.fn(), end: vi.fn() };
    r.clients.add(client as unknown as import("express").Response);
    expect(tables.update(r, 0, fresh(example()))).toBe(true);
    expect(tables.update(r, 0, fresh(empty()))).toBe(false);
    expect(client.write).toHaveBeenCalledTimes(1);
    expect(r.snapshot.table).toEqual(example());
    now += 7200001;
    expect(tables.get(id)).toBeUndefined();
    expect(client.end).toHaveBeenCalled();
  });
  it("limits embeds to known venues and post paths", () => {
    expect(
      readPosts('{"lov":"p/abc_123","fake":"reel/1234","tsuku":"https://bad.example"}'),
    ).toEqual({ lov: "p/abc_123" });
    expect(readPosts("oops")).toEqual({});
  });
  it("decodes route shapes and rejects incomplete points", () => {
    expect(decodeShape("_p~iF~ps|U_ulLnnqC")).toEqual([
      [-120.2, 38.5],
      [-120.95, 40.7],
    ]);
    expect(() => decodeShape("_p~i")).toThrow();
  });
  it("uses successful routes when another request fails", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            planConnection: {
              edges: [
                {
                  node: {
                    duration: 650,
                    legs: [{ legGeometry: { points: "_p~iF~ps|U_ulLnnqC" } }],
                  },
                },
              ],
            },
          },
        }),
      })
      .mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", request);
    const t = example();
    const result = await tripBatch("https://example.org", {
      guests: t.people,
      ids: ["tsuku"],
      time: t.time,
    });
    expect(Object.keys(result)).toHaveLength(1);
    const r = result[routeKey(t.people[0], venues[0], t.time)];
    expect(r).toMatchObject({ estimated: false, minutes: 11 });
    expect(
      rank(t, result)
        .find((m) => m.venue.id === "tsuku")
        ?.trips.map((x) => x?.estimated),
    ).toEqual([false, true, true]);
  });
});

describe("Montréal photo discovery", () => {
  it("keeps each diner’s budget and restrictions in photo-only searches", () => {
    const t = interpret(empty(), "Show me photos of vegetarian pizza for two under $25 each");
    expect(t).toMatchObject({ photosOnly: true, budget: 2500, q: "pizza" });
    expect(rank(t).map((m) => m.venue.id)).toEqual(["magpie", "il", "gema"]);
    expect(
      rank(t).every(
        (m) =>
          m.order.length === 2 &&
          m.order.every((d) => d.photo && d.cents! <= 2500 && d.diet !== "any"),
      ),
    ).toBe(true);
    expect(rank(interpret(t, "McGill")).length).toBe(3);
    expect(rank(interpret(t, "peanut allergy"))).toHaveLength(0);
  });
  it("excludes gallery-only imagery and respects unknown prices", () => {
    const tacos = rank(interpret(empty(), "tacos avec photos"));
    expect(tacos.map((m) => m.venue.id).sort()).toEqual([
      "capital-tacos",
      "drummond",
      "lov",
      "monkland",
      "paul",
      "union",
    ]);
    expect(tacos.every((m) => m.dish.photo && m.dish.name !== "Coliflor")).toBe(true);
    expect(rank(interpret(empty(), "butter chicken with photos under $50"))).toHaveLength(0);
    const missing = interpret(empty(), "miso ramen with photos");
    expect(answer(missing, rank(missing)[0], false)).toMatch(/without a dish photo/);
    expect(rank(interpret(missing, "include unphotographed")).length).toBe(4);
  });
});

it("finds reviewed visual cues in either language without inferring ingredient safety", () => {
  const bowls = rank(interpret(empty(), "Show me something colorful and vegetarian"));
  expect(bowls.length).toBeGreaterThan(0);
  expect(bowls.every((m) => m.dish.photo && m.dish.diet !== "any")).toBe(true);
  expect(
    rank(interpret(empty(), "un plat doré avec photos")).some((m) => m.venue.id === "il"),
  ).toBe(true);
  expect(
    rank(interpret(empty(), "green curry with photos")).some((m) => m.dish.name === "Saag Paneer"),
  ).toBe(true);
  expect(rank(interpret(empty(), "something colorful with a nut allergy"))).toHaveLength(0);
});

it("fits a nearby restaurant beside a large cluster while keeping the label and its photo bounds", () => {
  const place = placer(830, 554, false);
  const ramen = place(465, 28, 79, "Goma Vegan Ramen", 218, 55, 225);
  const risotto = place(445, 387, 58, "Risotto truffé", 178, 55, 165);
  const poutine = place(572, 141, 58, "Poutine portugaise", 217, 55);
  expect([ramen, risotto, poutine].every((p) => p.caption)).toBe(true);
  expect(Math.hypot(poutine.x - poutine.sx, poutine.y - poutine.sy)).toBeLessThan(165);
  expect(poutine.x).toBeGreaterThan(ramen.x + 220);
});

it("keeps strict budgets through saving and treats the inclusive limit differently", () => {
  const strict = interpret(empty(), "Burgers for three under $60 total");
  const saved = snapshotSchema.parse(fresh(strict)).table;
  expect(saved).toMatchObject({ budget: 6000, budgetExclusive: true, total: true });
  expect(rank(saved).every((m) => m.total! < 6000)).toBe(true);
  const inclusive = interpret(saved, "up to $60 total");
  expect(
    rank(inclusive)
      .filter((m) => m.total === 6000)
      .map((m) => m.venue.id),
  ).toEqual(expect.arrayContaining(["aux", "west"]));
  expect(rank(interpret(strict, "under $60.01 total")).some((m) => m.total === 6000)).toBe(true);
  const each = interpret(empty(), "Burger pour trois, moins de 20 $ par personne");
  expect(each).toMatchObject({ budget: 2000, budgetExclusive: true, total: false });
  expect(rank(each).some((m) => m.venue.id === "aux")).toBe(false);
  const exact = interpret(each, "jusqu’à 20 $ par personne");
  expect(exact).toMatchObject({ budget: 2000, budgetExclusive: false, time: "" });
  expect(rank(exact).some((m) => m.venue.id === "aux")).toBe(true);
});
